import { CurrentUser, UserRole } from '@psychology/types';
import { Prisma } from '@prisma/client';
import { NotFoundException } from '@nestjs/common';

/**
 * Which conversations a user may see. Staff and admins never see a case they wrote themselves
 * (a staff member writing as a parent; owner, 2026-12-11): they cannot read or answer their own case.
 * An admin who picked a section in the dashboard sees only that role's cases (`user.section`).
 */
export function conversationScope(user: CurrentUser): Prisma.ConversationWhereInput {
  if (user.role === UserRole.STUDENT) return { studentId: user.id };
  const notOwn = { studentId: { not: user.id } };
  if (user.role === UserRole.ADMIN) return user.section ? { recipientRoleId: user.section, ...notOwn } : notOwn;
  return { recipientRoleId: user.staffRoleId || '__unassigned__', ...notOwn };
}

export function assertConversationAccess(
  conversation: { studentId: string; recipientRoleId: string },
  user: CurrentUser,
) {
  if (user.role === UserRole.STUDENT) {
    if (conversation.studentId === user.id) return;
    throw new NotFoundException('Murojaat topilmadi.');
  }
  if (conversation.studentId === user.id) throw new NotFoundException('Murojaat topilmadi.');
  if (user.role === UserRole.ADMIN) return;
  if (user.role === UserRole.STAFF && user.staffRoleId === conversation.recipientRoleId) return;
  throw new NotFoundException('Murojaat topilmadi.');
}
