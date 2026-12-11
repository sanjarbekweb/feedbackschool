import { conversationScope, assertConversationAccess } from '../common/conversation-access';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import {
  ConversationCategory,
  ConversationStatus,
  SenderType,
  UserRole,
  CurrentUser,
  PaginatedResponse,
  ConversationDetail,
  ConversationListItem,
} from '@psychology/types';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { UsersService } from '../users/users.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeService } from '../realtime/realtime.service';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { UpdateConversationDto } from './dto/update-conversation.dto';
import { ConversationFilterDto } from './dto/conversation-filter.dto';
import { InMemoryCacheService } from '../common/cache/in-memory-cache.service';
import * as crypto from 'crypto';

/** One line of a message for the chat list: whitespace collapsed, at most 140 characters. */
const preview = (text: string) => {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > 140 ? `${line.slice(0, 139)}…` : line;
};

@Injectable()
export class ConversationsService {

  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly realtimeService: RealtimeService,
    private readonly cache: InMemoryCacheService,
  ) {}

  /**
   * Generates a collision-resistant non-sensitive Case ID e.g. "#A81F42"
   */
  private generateCaseId(): string {
    const hex = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `#${hex}`;
  }

  /**
   * Creates a new conversation case with an initial message, for the person writing through the bot.
   * Only the bot calls this: `studentTelegramId` is the sender Telegram vouched for. There is deliberately
   * no REST endpoint, so nobody can open a case in someone else's name (review 2026-12-11).
   */
  async createConversation(dto: CreateConversationDto & { studentTelegramId: string }, sourceKey?: string) {
    const studentUser = await this.usersService.getOrCreateStudent(dto.studentTelegramId);

    if (!dto.initialMessage.trim() || dto.initialMessage.length > 4000) throw new BadRequestException('Xabar 1–4000 belgidan iborat bo‘lsin.');
    if (sourceKey) {
      const existing = await this.prisma.message.findUnique({ where: { sourceKey }, include: { conversation: true } });
      if (existing && existing.senderId === studentUser.id) return existing.conversation;
    }
    const recipientRoleId = dto.recipientRoleId || 'psychologist';
    // Standard roles are synced at boot; the cached role list avoids a query on the hot path.
    const recipient = (await this.usersService.listRoles(true)).some((role) => role.id === recipientRoleId);
    if (!recipient) throw new BadRequestException('Qabul qiluvchi hozir mavjud emas.');
    const caseId = this.generateCaseId();

    // Atomic transaction: create case + initial message
    const result = await this.prisma.transact(async (tx) => {
      const conversation = await tx.conversation.create({
        data: {
          caseId,
          recipientRoleId,
          studentId: studentUser.id,
          category: dto.category,
          status: ConversationStatus.UNANSWERED,
        },
    });

    const message = await tx.message.create({
      data: {
        conversationId: conversation.id,
        senderId: studentUser.id,
        senderType: SenderType.STUDENT,
        content: dto.initialMessage.trim(),
        sourceKey,
      },
    });

    await this.notificationsService.enqueueStaff(tx, recipientRoleId, caseId, true);
    return { conversation, message };
    });
    this.notificationsService.triggerDrain?.();

    const createdAtIso = result.conversation.createdAt.toISOString();

    // Audit log (INVARIANT: never includes message content)
    void this.auditService.record({
      actorId: studentUser.id,
      action: 'CONVERSATION_CREATED',
      targetType: 'CONVERSATION',
      targetId: result.conversation.id,
      metadata: {
        caseId,
        category: dto.category,
      },
    });

    // Push realtime SSE event to staff dashboard
    this.realtimeService.emit({
      type: 'CONVERSATION_CREATED',
      recipientRoleId,
      timestamp: createdAtIso,
      payload: {
        conversationId: result.conversation.id,
        caseId,
        category: dto.category,
        status: ConversationStatus.UNANSWERED,
        createdAt: createdAtIso,
      },
    });

    this.cache.invalidateTags('conversations', 'statistics');

    return result.conversation;
  }

  /**
   * Retrieves conversations with filtering and pagination.
   * Enforces server-side ownership: students see ONLY their own conversations.
   */
  async findAll(
    filter: ConversationFilterDto,
    currentUser: CurrentUser,
  ): Promise<PaginatedResponse<ConversationListItem>> {
    const cacheKey = `conv:list:${currentUser.id}:${currentUser.role}:${currentUser.section ?? ''}:${filter.page}:${filter.limit}:${filter.status || ''}:${filter.category || ''}:${filter.search || ''}:${filter.sortBy || ''}:${filter.date || ''}`;
    const cached = this.cache.get<PaginatedResponse<ConversationListItem>>(cacheKey);
    if (cached) {
      return cached;
    }

    const page = filter.page;
    const limit = filter.limit;
    const skip = (page - 1) * limit;

    // Ownership and role scope (students: own cases; staff: their role; admins: all or the chosen section).
    const where: Prisma.ConversationWhereInput = conversationScope(currentUser);

    if (filter.status) {
      where.status = filter.status;
    }

    if (filter.category) {
      where.category = filter.category;
    }

    if (filter.date) {
      const startOfDay = new Date(`${filter.date}T00:00:00.000+05:00`);
      const endOfDay = new Date(`${filter.date}T23:59:59.999+05:00`);
      if (!isNaN(startOfDay.getTime()) && !isNaN(endOfDay.getTime())) {
        where.createdAt = {
          gte: startOfDay,
          lte: endOfDay,
        };
      }
    }

    if (filter.search) {
      // Case number, name, a parent's child or class. Few hundred people: a scan of users is fine.
      where.OR = [
        { caseId: { contains: filter.search, mode: 'insensitive' } },
        { student: { fullName: { contains: filter.search, mode: 'insensitive' } } },
        { student: { childName: { contains: filter.search, mode: 'insensitive' } } },
        { student: { className: { contains: filter.search, mode: 'insensitive' } } },
      ];
    }

    let orderBy: Prisma.ConversationOrderByWithRelationInput = {
      lastMessageAt: 'desc',
    };
    if (filter.sortBy === 'newest') {
      orderBy = { createdAt: 'desc' };
    } else if (filter.sortBy === 'oldest') {
      orderBy = { createdAt: 'asc' };
    }

    const [conversations, total] = await Promise.all([
      this.prisma.conversation.findMany({
        where,
        select: {
          id: true,
          caseId: true,
          recipientRoleId: true,
          status: true,
          category: true,
          createdAt: true,
          lastMessageAt: true,
          student: {
            select: {
              studentIdentifier: true,
              fullName: true,
              className: true,
              kind: true,
              childName: true,
            },
          },
          _count: {
            select: { messages: true },
          },
          // Chat-list preview. Prisma loads these for the whole page in one extra query.
          messages: {
            select: { content: true, senderType: true, createdAt: true },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: 1,
          },
        },
        skip,
        take: limit,
        orderBy,
      }),
      this.prisma.conversation.count({ where }),
    ]);

    const totalPages = Math.ceil(total / limit);

    const result: PaginatedResponse<ConversationListItem> = {
      data: conversations.map(({ messages: [last], ...c }) => ({
        ...c,
        lastMessage: last ? { ...last, content: preview(last.content) } : null,
      })),
      meta: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    this.cache.set(cacheKey, result, 30, ['conversations']);

    return result;
  }

  /**
   * Returns active case counts by day for a given month in Tashkent timezone.
   */
  async getCalendarDates(
    month: string | undefined,
    currentUser: CurrentUser,
  ): Promise<Record<string, number>> {
    // Admins see every role unless they picked a section; staff see their own role.
    const admin = currentUser.role === UserRole.ADMIN && !currentUser.section;
    const roleId = currentUser.section || currentUser.staffRoleId || '__unassigned__';
    const targetMonth = month && /^\d{4}-\d{2}$/.test(month)
      ? month
      : new Date().toISOString().slice(0, 7);

    const cacheKey = `conv:cal:${currentUser.id}:${currentUser.role}:${currentUser.section ?? ''}:${targetMonth}`;
    const cached = this.cache.get<Record<string, number>>(cacheKey);
    if (cached) {
      return cached;
    }

    // Range predicate (Tashkent is UTC+5, no DST) so the createdAt index can be used.
    const [year, mon] = targetMonth.split('-').map(Number) as [number, number];
    const from = new Date(Date.UTC(year, mon - 1, 1, -5));
    const to = new Date(Date.UTC(year, mon, 1, -5));
    const rows = await this.prisma.$queryRaw<{ date: string; count: number }[]>`
      SELECT TO_CHAR("createdAt" AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM-DD') AS date,
             COUNT(*)::int AS count
      FROM conversations
      WHERE (${admin} OR "recipientRoleId" = ${roleId})
        AND "createdAt" >= ${from} AND "createdAt" < ${to}
      GROUP BY 1
    `;

    const dates: Record<string, number> = {};
    for (const r of rows) {
      dates[r.date] = r.count;
    }

    this.cache.set(cacheKey, dates, 60, ['conversations']);
    return dates;
  }

  /**
   * Retrieves single conversation by ID.
   */
  async findOne(id: string, actor?: CurrentUser): Promise<ConversationDetail & { studentId: string; recipientRoleId: string }> {
    const cacheKey = `conv:detail:${id}`;
    const cached = this.cache.get<ConversationDetail & { studentId: string; recipientRoleId: string }>(cacheKey);
    if (cached) {
      if (actor) assertConversationAccess(cached, actor);
      return cached;
    }

    const isCaseId = id.startsWith('#');
    const conversation = await this.prisma.conversation.findUnique({
      where: isCaseId ? { caseId: id } : { id },
      select: {
        id: true,
        studentId: true,
        recipientRoleId: true,
        caseId: true,
        status: true,
        category: true,
        createdAt: true,
        updatedAt: true,
        lastMessageAt: true,
        student: {
          select: {
            studentIdentifier: true,
            fullName: true,
            className: true,
            kind: true,
            childName: true,
          },
        },
        _count: {
          select: { messages: true },
        },
      },
    });

    if (!conversation) {
      throw new NotFoundException('Murojaat topilmadi');
    }

    this.cache.set(cacheKey, conversation, 60, ['conversations', `conv:${id}`]);

    if (actor) assertConversationAccess(conversation, actor);
    return conversation;
  }

  /**
   * Updates conversation status or category.
   */
  async update(id: string, dto: UpdateConversationDto, actor: CurrentUser) {
    const existing = await this.findOne(id, actor);

    const updated = await this.prisma.conversation.update({
      where: { id: existing.id }, // `id` may be a case number such as "#A81F42"
      data: {
        status: dto.status ?? existing.status,
        category: dto.category ?? existing.category,
      },
    });

    void this.auditService.record({
      actorId: actor.id,
      action: 'CONVERSATION_UPDATED',
      targetType: 'CONVERSATION',
      targetId: id,
      metadata: {
        fromStatus: existing.status,
        toStatus: updated.status,
        fromCategory: existing.category,
        toCategory: updated.category,
      },
    });

    this.realtimeService.emit({
      type: 'CONVERSATION_UPDATED',
      recipientRoleId: existing.recipientRoleId,
      timestamp: updated.updatedAt.toISOString(),
      payload: {
        conversationId: updated.id,
        caseId: updated.caseId,
        status: updated.status as ConversationStatus,
        category: updated.category as ConversationCategory,
        updatedAt: updated.updatedAt.toISOString(),
      },
    });

    this.cache.invalidateTags('conversations', 'statistics', `conv:${id}`, `conv:${existing.id}`);

    return updated;
  }
}
