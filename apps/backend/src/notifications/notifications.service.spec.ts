import { NotificationsService } from './notifications.service';

describe('Durable notifications', () => {
  function fixture({ active = true, kind = 'STAFF_NEW' } = {}) {
    const job = { id: 'job', kind, target: kind === 'STUDENT' ? '555' : 'staff', caseId: '#CASE', attempts: 0 };
    const prisma = {
      $queryRaw: jest.fn().mockResolvedValueOnce([job]).mockResolvedValue([]),
      user: { findUnique: jest.fn().mockResolvedValue({ isActive: active, role: 'STAFF', telegramId: '123', staffRoleId: 'principal' }) },
      conversation: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'c-1', recipientRoleId: 'principal', category: 'ACADEMIC', recipientRole: { name: 'Direktor' },
        }),
      },
      message: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      notificationJob: { delete: jest.fn(), update: jest.fn() },
    };
    const service = new NotificationsService(prisma as never);
    const staff = jest.fn();
    const student = jest.fn();
    service.registerStaffNotifier(staff);
    service.registerStudentNotifier(student);
    return { service, staff, student, prisma };
  }

  it('sends only a case reference to the authorized staff member', async () => {
    const { service, staff, prisma } = fixture();
    await service.drain();
    expect(staff).toHaveBeenCalledWith({ telegramId: '123', conversationId: 'c-1', caseId: '#CASE', category: 'ACADEMIC', isNew: true });
    expect(prisma.notificationJob.delete).toHaveBeenCalledWith({ where: { id: 'job' } });
  });

  it('labels follow-up jobs as not new', async () => {
    const { service, staff } = fixture({ kind: 'STAFF' });
    await service.drain();
    expect(staff).toHaveBeenCalledWith(expect.objectContaining({ isNew: false }));
  });

  it('does not notify a disabled staff account', async () => {
    const { service, staff } = fixture({ active: false });
    await service.drain();
    expect(staff).not.toHaveBeenCalled();
  });

  it('does not notify staff after recipient membership changes', async () => {
    const { service, staff, prisma } = fixture();
    prisma.conversation.findUnique.mockResolvedValue({ id: 'c-1', recipientRoleId: 'psychologist', category: 'GENERAL' });
    await service.drain();
    expect(staff).not.toHaveBeenCalled();
  });

  it('does not tell a staff member about the case they wrote as a parent', async () => {
    const { service, staff, prisma } = fixture();
    prisma.conversation.findUnique.mockResolvedValue({ id: 'c-1', recipientRoleId: 'principal', category: 'GENERAL', studentId: 'staff' });
    await service.drain();
    expect(staff).not.toHaveBeenCalled();
  });

  it('delivers every undelivered staff reply to the student in one notice, oldest first', async () => {
    const { service, student, prisma } = fixture({ kind: 'STUDENT' });
    prisma.$queryRaw.mockReset();
    prisma.$queryRaw
      .mockResolvedValueOnce([{ id: 'job', kind: 'STUDENT', target: '555', caseId: '#CASE', attempts: 0 }])
      .mockResolvedValueOnce([
        { id: 'm2', content: 'Ikkinchi', createdAt: new Date(2000) },
        { id: 'm1', content: 'Birinchi', createdAt: new Date(1000) },
      ]);
    await service.drain();
    expect(student).toHaveBeenCalledWith(
      expect.objectContaining({ telegramId: '555', roleName: 'Direktor', replies: ['Birinchi', 'Ikkinchi'] }),
    );
    expect(prisma.notificationJob.delete).toHaveBeenCalled();
  });

  it('skips the student notice when the replies were already delivered by an earlier job', async () => {
    const { service, student, prisma } = fixture({ kind: 'STUDENT' });
    await service.drain();
    expect(student).not.toHaveBeenCalled();
    expect(prisma.notificationJob.delete).toHaveBeenCalled();
  });

  it('releases claimed replies when Telegram fails, so the retry can deliver them', async () => {
    const { service, student, prisma } = fixture({ kind: 'STUDENT' });
    prisma.$queryRaw.mockReset();
    prisma.$queryRaw
      .mockResolvedValueOnce([{ id: 'job', kind: 'STUDENT', target: '555', caseId: '#CASE', attempts: 0 }])
      .mockResolvedValueOnce([{ id: 'm1', content: 'Salom', createdAt: new Date() }]);
    student.mockRejectedValue(new Error('network'));
    await service.drain();
    expect(prisma.message.updateMany).toHaveBeenCalledWith({ where: { id: { in: ['m1'] } }, data: { readAt: null } });
    expect(prisma.notificationJob.update).toHaveBeenCalled();
  });

  it('persists a retry and honors Telegram retry_after without deleting the job', async () => {
    const { service, staff, prisma } = fixture();
    staff.mockRejectedValue({ parameters: { retry_after: 90 } });
    const before = Date.now();
    await service.drain();
    expect(prisma.notificationJob.delete).not.toHaveBeenCalled();
    const update = prisma.notificationJob.update.mock.calls[0]?.[0];
    expect(update.data.attempts).toEqual({ increment: 1 });
    expect(update.data.availableAt.getTime()).toBeGreaterThanOrEqual(before + 90_000);
  });
});
