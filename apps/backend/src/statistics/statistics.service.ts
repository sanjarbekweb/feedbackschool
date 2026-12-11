import { Injectable } from '@nestjs/common';
import { CurrentUser, DashboardStatistics, SectionSummary, UserRole } from '@psychology/types';
import { PrismaService } from '../database/prisma.service';
import { InMemoryCacheService } from '../common/cache/in-memory-cache.service';

@Injectable()
export class StatisticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: InMemoryCacheService,
  ) {}

  invalidateCache() {
    this.cache.invalidateTags('statistics');
  }

  async getDashboardStatistics(actor?: CurrentUser): Promise<DashboardStatistics> {
    // Admins see every role unless they picked a section; staff see their own role.
    const admin = actor?.role === UserRole.ADMIN && !actor.section;
    const roleId = actor?.section || actor?.staffRoleId || '__unassigned__';
    const cacheKey = `stats:${admin ? 'admin' : `role:${roleId}`}`;

    const cached = this.cache.get<DashboardStatistics>(cacheKey);
    if (cached) {
      return cached;
    }

    const [[row], totalStudents, categoryRows, dutyRole] = await Promise.all([
      this.prisma.$queryRaw<DashboardStatistics[]>`
        WITH scoped AS (
          SELECT id, status, "lastMessageAt" FROM conversations WHERE (${admin} OR "recipientRoleId" = ${roleId})
        ), responses AS (
          SELECT m."conversationId",
            MIN(m."createdAt") FILTER (WHERE m."senderType" = 'STUDENT') AS student_at,
            MIN(m."createdAt") FILTER (WHERE m."senderType" = 'STAFF') AS staff_at
          FROM messages m JOIN scoped c ON c.id = m."conversationId" GROUP BY m."conversationId"
        )
        SELECT COUNT(*)::int AS "totalConversations",
          COUNT(*) FILTER (WHERE status = 'UNANSWERED')::int AS "unansweredCount",
          COUNT(*) FILTER (WHERE status = 'IN_PROGRESS')::int AS "inProgressCount",
          COUNT(*) FILTER (WHERE status = 'ANSWERED')::int AS "answeredCount",
          COUNT(*) FILTER (WHERE status = 'CLOSED')::int AS "closedCount",
          COUNT(*) FILTER (WHERE "lastMessageAt" >= NOW() - INTERVAL '24 hours')::int AS "recentActivityCount",
          (SELECT ROUND(AVG(EXTRACT(EPOCH FROM (staff_at - student_at)) / 60))::int
            FROM responses WHERE staff_at >= student_at) AS "averageResponseTimeMinutes"
        FROM scoped
      `,
      this.prisma.user.count({
        where: {
          role: UserRole.STUDENT,
          conversations: admin ? undefined : { some: { recipientRoleId: roleId } },
        },
      }),
      this.prisma.$queryRaw<{ category: string; count: number }[]>`
        SELECT category, COUNT(*)::int as count
        FROM conversations
        WHERE (${admin} OR "recipientRoleId" = ${roleId})
        GROUP BY category
      `,
      this.resolveDutyRole(actor),
    ]);

    if (!row) throw new Error('Statistika hisoblanmadi.');

    const categoryBreakdown: Record<string, number> = {
      GENERAL: 0,
      ACADEMIC: 0,
      PERSONAL: 0,
      SOCIAL: 0,
      URGENT: 0,
    };
    for (const cat of categoryRows) {
      if (cat.category in categoryBreakdown) {
        categoryBreakdown[cat.category] = cat.count;
      }
    }

    const result: DashboardStatistics = {
      ...row,
      totalStudents,
      categoryBreakdown,
      dutyRole,
    };

    this.cache.set(cacheKey, result, 60, ['statistics']);

    return result;
  }

  /**
   * The section the numbers are about: the admin's chosen section, the staff member's role, or
   * "Barcha bo‘limlar" for an admin looking at everything. (It used to pick an arbitrary role for admins,
   * so a principal signed in as admin saw "Psixolog"; review 2026-12-11.)
   */
  private async resolveDutyRole(actor?: CurrentUser): Promise<string> {
    const roleId = actor?.section || actor?.staffRoleId;
    if (!roleId) return 'Barcha bo‘limlar';
    const role = await this.prisma.staffRole.findUnique({ where: { id: roleId }, select: { name: true } });
    return role?.name ?? 'Bo‘lim';
  }

  /** Every active section with its waiting and total counts, in one grouped query (admin section picker). */
  async getSections(actor: CurrentUser): Promise<SectionSummary[]> {
    const cacheKey = `stats:sections:${actor.id}`;
    const cached = this.cache.get<SectionSummary[]>(cacheKey);
    if (cached) return cached;

    const [roles, rows] = await Promise.all([
      this.prisma.staffRole.findMany({ where: { isActive: true }, select: { id: true, name: true } }),
      this.prisma.$queryRaw<{ roleId: string; unanswered: number; total: number }[]>`
        SELECT "recipientRoleId" AS "roleId",
          COUNT(*) FILTER (WHERE status = 'UNANSWERED')::int AS unanswered,
          COUNT(*)::int AS total
        FROM conversations WHERE "studentId" <> ${actor.id}
        GROUP BY 1
      `,
    ]);
    const counts = new Map(rows.map((r) => [r.roleId, r]));
    const sections = roles.map((r) => ({
      id: r.id,
      name: r.name,
      unanswered: counts.get(r.id)?.unanswered ?? 0,
      total: counts.get(r.id)?.total ?? 0,
    }));
    this.cache.set(cacheKey, sections, 30, ['statistics']);
    return sections;
  }
}

