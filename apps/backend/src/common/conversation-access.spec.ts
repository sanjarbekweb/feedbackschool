import { assertConversationAccess, conversationScope } from './conversation-access';
import { UserRole } from '@psychology/types';

describe('Recipient boundaries', () => {
  const conversation = { studentId: 'student', recipientRoleId: 'psychologist' };
  it('isolates students and denies unassigned staff', () => {
    expect(conversationScope({ id: 'student', role: UserRole.STUDENT })).toEqual({ studentId: 'student' });
    expect(() => assertConversationAccess(conversation, { id: 'staff', role: UserRole.STAFF })).toThrow();
  });
  it('a principal is not implicitly an administrator', () => {
    expect(() => assertConversationAccess(conversation, { id: 'principal', role: UserRole.STAFF, staffRoleId: 'principal' })).toThrow();
  });
  it('keeps administrator access explicit', () => {
    expect(conversationScope({ id: 'admin', role: UserRole.ADMIN })).toEqual({ studentId: { not: 'admin' } });
    expect(() => assertConversationAccess(conversation, { id: 'admin', role: UserRole.ADMIN })).not.toThrow();
  });
  it('keeps staff and admins out of a case they wrote themselves as a parent', () => {
    const own = { studentId: 'staff', recipientRoleId: 'psychologist' };
    const staff = { id: 'staff', role: UserRole.STAFF, staffRoleId: 'psychologist' };
    expect(conversationScope(staff)).toEqual({ recipientRoleId: 'psychologist', studentId: { not: 'staff' } });
    expect(() => assertConversationAccess(own, staff)).toThrow();
    expect(() => assertConversationAccess({ ...own, studentId: 'admin' }, { id: 'admin', role: UserRole.ADMIN })).toThrow();
    expect(() => assertConversationAccess(conversation, staff)).not.toThrow();
  });
});
