import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { Prisma, NotificationJob } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';

/** A new case, or a follow-up from the student, for one staff member. Never carries message text. */
export interface StaffCaseNotice {
  telegramId: string;
  conversationId: string;
  caseId: string;
  category: string;
  isNew: boolean;
}
/** Staff replies the student has not received yet, delivered as one notification. */
export interface StaffReplyNotice {
  telegramId: string;
  conversationId: string;
  caseId: string;
  category: string;
  roleId: string;
  roleName: string;
  /** Reply texts, oldest first. Empty when `INCLUDE_REPLY_IN_NOTIFICATION` is off. */
  replies: string[];
}
export type StaffNotifier = (notice: StaffCaseNotice) => Promise<void>;
export type StudentNotifier = (notice: StaffReplyNotice) => Promise<void>;

/**
 * Owner decision 2026-12-03: the student reads the reply inside the notification itself.
 * Set to false to send only "reply arrived" + a button (nothing readable on the lock screen).
 */
export const INCLUDE_REPLY_IN_NOTIFICATION = true;

const BATCH = 25;
const MAX_ATTEMPTS = 12;

@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  private staffNotifier?: StaffNotifier;
  private studentNotifier?: StudentNotifier;
  private timer?: ReturnType<typeof setInterval>;
  private housekeeping?: ReturnType<typeof setInterval>;
  private running?: Promise<void>;

  constructor(private readonly prisma: PrismaService) {}
  registerStaffNotifier(notifier: StaffNotifier) { this.staffNotifier = notifier; }
  registerStudentNotifier(notifier: StudentNotifier) { this.studentNotifier = notifier; }

  /** `isNew`: a brand-new case (vs. a follow-up message on an existing one). */
  async enqueueStaff(tx: Prisma.TransactionClient, roleId: string, caseId: string, isNew = false) {
    // One query: members of the recipient role, falling back to admins when the role has none.
    const candidates = await tx.user.findMany({
      where: {
        isActive: true,
        telegramId: { not: null },
        OR: [{ staffRoleId: roleId, role: { in: ['STAFF', 'ADMIN'] } }, { role: 'ADMIN' }],
      },
      select: { id: true, staffRoleId: true },
    });
    const members = candidates.filter((user) => user.staffRoleId === roleId);
    const staff = members.length ? members : candidates;
    if (staff.length) {
      await tx.notificationJob.createMany({ data: staff.map((user) => ({ kind: isNew ? 'STAFF_NEW' : 'STAFF', target: user.id, caseId })) });
    }
  }
  async enqueueStudent(tx: Prisma.TransactionClient, telegramId: string, caseId: string) {
    await tx.notificationJob.create({ data: { kind: 'STUDENT', target: telegramId, caseId } });
  }
  triggerDrain() {
    if (!this.running) {
      this.running = this.drain().catch(() => {
        this.logger.error('Bildirishnoma navbatini qayta ishlashda xato.');
      }).finally(() => { this.running = undefined; });
    }
  }

  onModuleInit() {
    this.timer = setInterval(() => this.triggerDrain(), 20_000);
    this.timer.unref();
    this.housekeeping = setInterval(() => void this.cleanup(), 60 * 60_000);
    this.housekeeping.unref();
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    clearInterval(this.housekeeping);
    await this.running;
  }

  /** Delivers due jobs in batches until the queue is empty. */
  async drain() {
    if (!this.staffNotifier || !this.studentNotifier) return;
    for (;;) {
      // Lease jobs without holding a transaction open during network calls.
      const jobs = await this.prisma.$queryRaw<NotificationJob[]>`
        UPDATE "notification_jobs" SET "availableAt" = NOW() + INTERVAL '5 minutes'
        WHERE id IN (
          SELECT id FROM "notification_jobs" WHERE "availableAt" <= NOW() AND attempts < ${MAX_ATTEMPTS}
          ORDER BY "availableAt", "createdAt" LIMIT ${BATCH} FOR UPDATE SKIP LOCKED
        ) RETURNING *
      `;
      await Promise.all(jobs.map((job) => this.deliver(job)));
      if (jobs.length < BATCH) return;
    }
  }

  /** Storage hygiene: expired bot sessions and permanently failed jobs are never read again. */
  async cleanup() {
    try {
      // Dead jobs are counted by kind before they go, so a lost notification is never silent (review 2026-12-11).
      const dead = await this.prisma.notificationJob.groupBy({ by: ['kind'], where: { attempts: { gte: MAX_ATTEMPTS } }, _count: true });
      if (dead.length) {
        this.logger.error(`Notifications given up after ${MAX_ATTEMPTS} tries: ${dead.map((d) => `${d.kind} ×${d._count}`).join(', ')}`);
      }
      await Promise.all([
        this.prisma.botSession.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
        this.prisma.notificationJob.deleteMany({ where: { attempts: { gte: MAX_ATTEMPTS } } }),
      ]);
    } catch {
      this.logger.warn('Housekeeping failed; will retry next hour.');
    }
  }

  private async deliver(job: NotificationJob) {
    try {
      if (job.kind.startsWith('STAFF')) await this.deliverToStaff(job);
      else await this.deliverToStudent(job);
      await this.prisma.notificationJob.delete({ where: { id: job.id } });
    } catch (error: unknown) {
      const err = error as {
        error_code?: number;
        description?: string;
        message?: string;
        parameters?: { retry_after?: number };
      };
      const desc = (err?.description || err?.message || '').toLowerCase();
      if (err?.error_code === 403 || desc.includes('bot was blocked by the user') || desc.includes('user is deactivated')) {
        this.logger.warn(`Bildirishnoma bekor qilindi (foydalanuvchi botni bloklagan): target=${job.target}`);
        await this.prisma.notificationJob.delete({ where: { id: job.id } });
        return;
      }
      const retry = err.parameters?.retry_after;
      const seconds = Math.max(retry || 0, Math.min(3600, 2 ** (job.attempts + 1)));
      await this.prisma.notificationJob.update({ where: { id: job.id }, data: {
        attempts: { increment: 1 }, availableAt: new Date(Date.now() + seconds * 1000),
      } });
      this.logger.warn(job.attempts >= MAX_ATTEMPTS - 1 ? 'Bildirishnoma yuborilmadi; navbatni tekshiring.' : 'Bildirishnoma qayta yuboriladi.');
    }
  }

  private async deliverToStaff(job: NotificationJob) {
    const [user, conversation] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: job.target },
        select: { isActive: true, telegramId: true, role: true, staffRoleId: true },
      }),
      this.prisma.conversation.findUnique({
        where: { caseId: job.caseId },
        select: { id: true, recipientRoleId: true, category: true, studentId: true },
      }),
    ]);
    // Staff writing as a parent are not told about their own case.
    const allowed =
      user?.isActive &&
      user.telegramId &&
      conversation &&
      conversation.studentId !== job.target &&
      (user.role === 'ADMIN' || (user.role === 'STAFF' && user.staffRoleId === conversation.recipientRoleId));
    if (!allowed) return;
    await this.staffNotifier!({
      telegramId: user.telegramId!,
      conversationId: conversation.id,
      caseId: job.caseId,
      category: conversation.category,
      isNew: job.kind === 'STAFF_NEW',
    });
  }

  /**
   * Claims every staff reply the student has not received yet (atomically, so two jobs
   * for a burst of replies send one notification), sends them, and releases the claim
   * if Telegram fails so the retry still has something to deliver.
   */
  private async deliverToStudent(job: NotificationJob) {
    const conversation = await this.prisma.conversation.findUnique({
      where: { caseId: job.caseId },
      select: { id: true, category: true, recipientRoleId: true, recipientRole: { select: { name: true } } },
    });
    if (!conversation) return;
    const claimed = await this.prisma.$queryRaw<{ id: string; content: string; createdAt: Date }[]>`
      UPDATE "messages" SET "readAt" = NOW()
      WHERE "conversationId" = ${conversation.id} AND "senderType" = 'STAFF' AND "readAt" IS NULL
      RETURNING id, content, "createdAt"
    `;
    if (!claimed.length) return; // already delivered together with an earlier reply
    claimed.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    try {
      await this.studentNotifier!({
        telegramId: job.target,
        conversationId: conversation.id,
        caseId: job.caseId,
        category: conversation.category,
        roleId: conversation.recipientRoleId,
        roleName: conversation.recipientRole.name,
        replies: INCLUDE_REPLY_IN_NOTIFICATION ? claimed.slice(-5).map((m) => m.content) : [],
      });
    } catch (error) {
      await this.prisma.message
        .updateMany({ where: { id: { in: claimed.map((m) => m.id) } }, data: { readAt: null } })
        .catch(() => {});
      throw error;
    }
  }
}
