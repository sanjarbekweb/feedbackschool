import { ExecutionContext, NotFoundException } from '@nestjs/common';
import { ConversationOwnershipGuard } from './ownership.guard';
import { UserRole } from '@psychology/types';

describe('ConversationOwnershipGuard', () => {
  let guard: ConversationOwnershipGuard;
  let prisma: { conversation: { findUnique: jest.Mock } };

  beforeEach(() => {
    prisma = {
      conversation: {
        findUnique: jest.fn(),
      },
    };
    guard = new ConversationOwnershipGuard(prisma as any);
  });

  function createMockContext(user: any, params: any): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({
          user,
          params,
        }),
      }),
    } as unknown as ExecutionContext;
  }

  it('should allow ADMIN to access a conversation of any role', async () => {
    prisma.conversation.findUnique.mockResolvedValue({ studentId: 'student-1', recipientRoleId: 'principal' });
    const context = createMockContext({ id: 'admin-1', role: UserRole.ADMIN }, { id: 'any-conv-id' });
    await expect(guard.canActivate(context)).resolves.toBe(true);
  });

  it('should hide from an ADMIN the case they wrote themselves as a parent', async () => {
    prisma.conversation.findUnique.mockResolvedValue({ studentId: 'admin-1', recipientRoleId: 'principal' });
    const context = createMockContext({ id: 'admin-1', role: UserRole.ADMIN }, { id: 'own-case' });
    await expect(guard.canActivate(context)).rejects.toThrow(NotFoundException);
  });

  it('should look a case number up by caseId', async () => {
    prisma.conversation.findUnique.mockResolvedValue({ studentId: 'student-1', recipientRoleId: 'principal' });
    const context = createMockContext({ id: 'admin-1', role: UserRole.ADMIN }, { id: '#A81F42' });
    await guard.canActivate(context);
    expect(prisma.conversation.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { caseId: '#A81F42' } }));
  });

  it('should allow STUDENT to access their own conversation', async () => {
    prisma.conversation.findUnique.mockResolvedValue({
      studentId: 'student-1',
    });

    const context = createMockContext(
      { id: 'student-1', role: UserRole.STUDENT },
      { id: 'conv-123' },
    );

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
    expect(prisma.conversation.findUnique).toHaveBeenCalledWith({
      where: { id: 'conv-123' },
      select: { studentId: true, recipientRoleId: true },
    });
  });

  it('should throw NotFoundException (IDOR mitigation) when a student attempts to access another student conversation', async () => {
    prisma.conversation.findUnique.mockResolvedValue({
      studentId: 'other-student-999',
    });

    const context = createMockContext(
      { id: 'student-1', role: UserRole.STUDENT },
      { id: 'conv-123' },
    );

    await expect(guard.canActivate(context)).rejects.toThrow(NotFoundException);
  });
  it('rejects staff assigned to a different role', async () => {
    prisma.conversation.findUnique.mockResolvedValue({ studentId: 'student-1', recipientRoleId: 'psychologist' });
    await expect(guard.canActivate(createMockContext({ id: 'staff-1', role: UserRole.STAFF, staffRoleId: 'principal' }, { id: 'conv' }))).rejects.toThrow(NotFoundException);
  });
  it('allows staff assigned to the recipient role', async () => {
    prisma.conversation.findUnique.mockResolvedValue({ studentId: 'student-1', recipientRoleId: 'psychologist' });
    await expect(guard.canActivate(createMockContext({ id: 'staff-1', role: UserRole.STAFF, staffRoleId: 'psychologist' }, { id: 'conv' }))).resolves.toBe(true);
  });

});
