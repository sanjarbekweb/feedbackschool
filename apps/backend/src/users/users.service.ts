import { Prisma, StaffRole, User } from '@prisma/client';
import { randomUUID } from 'crypto';
import * as bcrypt from 'bcryptjs';
import { CurrentUser } from '@psychology/types';
import { conversationScope } from '../common/conversation-access';
import { CreateStaffDto } from './staff.dto';
import { VALID_ROLE_IDS } from '../auth/staff-roles';
import { Injectable, BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { PaginatedResponse, PersonKind, StudentDirectoryItem, UserRole } from '@psychology/types';
import { PrismaService } from '../database/prisma.service';
import { InMemoryCacheService } from '../common/cache/in-memory-cache.service';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: InMemoryCacheService,
  ) {}

  /** Identity cache used to route every bot update. `null` = "not registered" (shorter TTL). */
  private readonly telegramUserCache = new Map<string, { user: User | null; expiresAt: number }>();
  private readonly studentCache = new Map<string, { user: User; expiresAt: number }>();
  private readonly rolesCache = new Map<boolean, { data: StaffRole[]; expiresAt: number }>();

  async findById(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
    });
  }

  async findByTelegramId(telegramId: string) {
    const now = Date.now();
    const cached = this.telegramUserCache.get(telegramId);
    if (cached && cached.expiresAt > now) return cached.user;

    const user = await this.prisma.user.findUnique({ where: { telegramId } });
    this.telegramUserCache.set(telegramId, { user, expiresAt: now + (user ? 60_000 : 30_000) });
    return user;
  }

  /** Call after any change to who a Telegram account is (role, active flag, creation). */
  private forgetTelegramUser(telegramId?: string | null) {
    if (!telegramId) return;
    this.telegramUserCache.delete(telegramId);
    this.studentCache.delete(telegramId);
  }

  async getOrCreateStudent(telegramId: string, studentIdentifier?: string) {
    const now = Date.now();
    const cached = this.studentCache.get(telegramId);
    if (cached && cached.expiresAt > now && cached.user.isActive && cached.user.studentIdentifier) {
      return cached.user;
    }

    let user = await this.prisma.user.upsert({
      where: { telegramId },
      update: {},
      create: { telegramId, role: UserRole.STUDENT, studentIdentifier: studentIdentifier || `S-${randomUUID().slice(0, 8)}` },
    });
    if (!user.isActive) {
      throw new ForbiddenException('Bu hisob faol emas.');
    }
    if (!user.studentIdentifier) {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: { studentIdentifier: studentIdentifier || `S-${randomUUID().slice(0, 8)}` },
      });
    }

    this.studentCache.set(telegramId, {
      user,
      expiresAt: now + 300_000, // 5 min TTL
    });
    this.telegramUserCache.set(telegramId, { user, expiresAt: now + 60_000 });

    return user;
  }

  /** Saves who is writing (student, parent, teacher) and what they typed; lists and cases show it on the next read. */
  async updateStudentProfile(
    telegramId: string,
    data: { kind?: PersonKind; fullName?: string; childName?: string | null; className?: string | null },
  ) {
    const user = await this.prisma.user.update({ where: { telegramId }, data });
    const now = Date.now();
    this.studentCache.set(telegramId, { user, expiresAt: now + 300_000 });
    this.telegramUserCache.set(telegramId, { user, expiresAt: now + 60_000 });
    this.cache.invalidateTags('conversations');
    return user;
  }

  async ensureStaffUser(telegramId: string, role: typeof UserRole.STAFF | typeof UserRole.ADMIN = UserRole.STAFF) {
    this.forgetTelegramUser(telegramId);
    const user = await this.prisma.user.upsert({
      where: { telegramId },
      update: { role },
      create: {
        telegramId,
        role,
      },
    });
    this.rolesCache.clear();
    return user;
  }

  /**
   * Telegram admins removed from ADMIN_TELEGRAM_IDS become ordinary staff and are signed out (review 2026-12-11).
   * Email-only admins (provisioned with a password) are not touched. An empty list changes nothing, so a
   * missing variable can never demote everyone.
   */
  async demoteAdminsExcept(telegramIds: string[]) {
    if (!telegramIds.length) return 0;
    const { count } = await this.prisma.user.updateMany({
      where: { role: UserRole.ADMIN, telegramId: { not: null, notIn: telegramIds } },
      data: { role: UserRole.STAFF, credentialVersion: { increment: 1 } },
    });
    if (count) {
      this.telegramUserCache.clear();
      this.rolesCache.clear();
    }
    return count;
  }

  /** Telegram chats of every staff/admin account, for per-chat bot settings (the Panel button). */
  async listStaffChats() {
    return this.prisma.user.findMany({
      where: { role: { in: [UserRole.STAFF, UserRole.ADMIN] }, telegramId: { not: null } },
      select: { telegramId: true, isActive: true },
      take: 200,
    });
  }

  async listStudents(
    page = 1,
    limit = 20,
    actor?: CurrentUser,
  ): Promise<PaginatedResponse<StudentDirectoryItem>> {
    const skip = (page - 1) * limit;
    const scope = actor ? conversationScope(actor) : { recipientRoleId: "__unassigned__" };
    const where = { role: UserRole.STUDENT, conversations: { some: scope } };
    const [students, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          studentIdentifier: true,
          fullName: true,
          className: true,
          kind: true,
          childName: true,
          createdAt: true,
          _count: {
            select: { conversations: { where: scope } },
          },
        },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.user.count({
        where,
      }),
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      data: students,
      meta: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }
  async listRoles(availableOnly = false) {
    const now = Date.now();
    const cached = this.rolesCache.get(availableOnly);
    if (cached && cached.expiresAt > now) {
      return cached.data;
    }

    const roles = await this.prisma.staffRole.findMany({
      where: availableOnly
        ? {
            isActive: true,
            OR: [
              { users: { some: { isActive: true, role: { in: [UserRole.STAFF, UserRole.ADMIN] } } } },
              { id: { in: VALID_ROLE_IDS } },
            ],
          }
        : {},
      orderBy: { name: 'asc' },
      take: 100,
    });

    this.rolesCache.set(availableOnly, {
      data: roles,
      expiresAt: now + 300_000, // 5 min TTL
    });

    return roles;
  }

  async createRole(name: string, actor: CurrentUser) {
    if (actor.role !== UserRole.ADMIN) throw new ForbiddenException();
    try {
      const result = await this.prisma.$transaction(
        async (tx) => {
          const role = await tx.staffRole.create({ data: { name: name.trim() } });
          await tx.auditLog.create({ data: { actorId: actor.id, action: 'ROLE_CREATED', targetType: 'STAFF_ROLE', targetId: role.id } });
          return role;
        },
        { maxWait: 10000, timeout: 20000 },
      );
      this.rolesCache.clear();
      return result;
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') throw new ConflictException('Bu lavozim mavjud.');
      throw error;
    }
  }

  async createStaff(dto: CreateStaffDto, actor: CurrentUser) {
    if (actor.role !== UserRole.ADMIN) throw new ForbiddenException();
    if (Boolean(dto.email) !== Boolean(dto.password)) throw new BadRequestException('Panel uchun elektron pochta va parolni birga kiriting.');
    const role = await this.prisma.staffRole.findFirst({ where: { id: dto.staffRoleId, isActive: true } });
    if (!role) throw new BadRequestException('Lavozim topilmadi.');
    const passwordHash = dto.password ? await bcrypt.hash(dto.password, 12) : null;
    const data = {
      displayName: dto.displayName.trim(), staffRoleId: role.id, role: UserRole.STAFF,
      email: dto.email?.trim().toLowerCase(), passwordHash, isActive: true,
    };
    try {
      const user = await this.prisma.$transaction(
        async (tx) => {
          // Someone who already pressed /start as a student becomes staff (same bot, same account).
          const existing = dto.telegramId
            ? await tx.user.findUnique({ where: { telegramId: dto.telegramId }, select: { id: true, role: true } })
            : null;
          if (existing && existing.role !== UserRole.STUDENT) throw new ConflictException('Bu Telegram hisobi allaqachon xodim sifatida qo‘shilgan.');
          const created = existing
            ? await tx.user.update({ where: { id: existing.id }, data: { ...data, credentialVersion: { increment: 1 } }, select: this.staffSelect })
            : await tx.user.create({ data: { ...data, telegramId: dto.telegramId }, select: this.staffSelect });
          await tx.auditLog.create({ data: { actorId: actor.id, action: 'STAFF_CREATED', targetType: 'USER', targetId: created.id } });
          return created;
        },
        { maxWait: 10000, timeout: 20000 },
      );
      this.rolesCache.clear();
      this.forgetTelegramUser(dto.telegramId);
      return user;
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      if ((error as { code?: string }).code === 'P2002') throw new ConflictException('Bu Telegram yoki pochta hisobi mavjud.');
      throw error;
    }
  }

  private readonly staffSelect = { id: true, displayName: true, email: true, role: true, staffRoleId: true, isActive: true, staffRole: true } as const;

  async listStaff(page: number, limit: number) {
    const where = { role: UserRole.STAFF };
    const [data, total] = await Promise.all([
      this.prisma.user.findMany({ where, select: this.staffSelect, skip: (page - 1) * limit, take: limit, orderBy: { createdAt: 'desc' } }),
      this.prisma.user.count({ where }),
    ]);
    const totalPages = Math.ceil(total / limit);
    return { data, meta: { page, limit, total, totalPages, hasNextPage: page < totalPages, hasPreviousPage: page > 1 } };
  }

  async setStaffActive(id: string, isActive: boolean, actor: CurrentUser) {
    if (actor.role !== UserRole.ADMIN) throw new ForbiddenException();
    const result = await this.prisma.$transaction(
      async (tx) => {
        const updateResult = await tx.user.updateMany({ where: { id, role: UserRole.STAFF }, data: { isActive, credentialVersion: { increment: 1 } } });
        if (!updateResult.count) throw new BadRequestException('Xodim topilmadi.');
        await tx.auditLog.create({ data: { actorId: actor.id, action: isActive ? 'STAFF_ENABLED' : 'STAFF_DISABLED', targetType: 'USER', targetId: id } });
        return { id, isActive };
      },
      { maxWait: 10000, timeout: 20000 },
    );
    this.rolesCache.clear();
    this.telegramUserCache.clear();
    this.studentCache.clear();
    return result;
  }

  // ─── Teachers' Telegram group (see telegram/bot/teacher-group.ts) ─────────────

  async isGroupMember(telegramId: string) {
    return Boolean(await this.prisma.groupMember.findUnique({ where: { telegramId }, select: { telegramId: true } }));
  }

  /** Upserts members; `isAdmin` is only ever raised here (the admin sync lowers it with `resetGroupAdmins`). */
  async saveGroupMembers(members: { telegramId: string; name?: string | null; isAdmin?: boolean }[]) {
    if (!members.length) return;
    await this.prisma.$transaction(
      members.map(({ telegramId, name, isAdmin }) =>
        this.prisma.groupMember.upsert({
          where: { telegramId },
          create: { telegramId, name: name ?? null, isAdmin: Boolean(isAdmin) },
          update: { ...(name && { name }), ...(isAdmin && { isAdmin: true }) },
        }),
      ),
    );
  }

  async removeGroupMember(telegramId: string) {
    await this.prisma.groupMember.deleteMany({ where: { telegramId } });
  }

  /** Before re-reading the group's admin list: nobody is an admin until Telegram says so again. */
  async resetGroupAdmins(keep: string[]) {
    await this.prisma.groupMember.updateMany({ where: { isAdmin: true, telegramId: { notIn: keep } }, data: { isAdmin: false } });
  }

  /** The group's admins (school leaders), with whether each is already set up as staff. For Sozlamalar. */
  async listGroupLeaders() {
    const leaders = await this.prisma.groupMember.findMany({
      where: { isAdmin: true },
      select: { telegramId: true, name: true },
      orderBy: { name: 'asc' },
      take: 100,
    });
    const staff = await this.prisma.user.findMany({
      where: { telegramId: { in: leaders.map((l) => l.telegramId) }, role: { in: [UserRole.STAFF, UserRole.ADMIN] } },
      select: { telegramId: true },
    });
    const isStaff = new Set(staff.map((u) => u.telegramId));
    return leaders.map((l) => ({ ...l, isStaff: isStaff.has(l.telegramId) }));
  }

  async loadBotSession(id: string) {
    const session = await this.prisma.botSession.findUnique({ where: { id } });
    return session && session.expiresAt.getTime() > Date.now() ? session.data : null;
  }
  async saveBotSession(id: string, data: Prisma.InputJsonValue) {
    await this.prisma.botSession.upsert({ where: { id },
      create: { id, data, expiresAt: new Date(Date.now() + 86400000) },
      update: { data, expiresAt: new Date(Date.now() + 86400000) },
    });
  }
}
