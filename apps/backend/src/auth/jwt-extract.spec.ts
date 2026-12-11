import { UserRole } from '@psychology/types';
import { extractToken, sectionFor } from './jwt.strategy';

const req = (over: Record<string, any> = {}) =>
  ({ headers: {}, cookies: {}, query: {}, get: (h: string) => over.headers?.[h], ...over }) as any;

describe('extractToken', () => {
  it('prefers the Authorization header over an older cookie', () => {
    expect(extractToken(req({ headers: { authorization: 'Bearer new' }, cookies: { access_token: 'old' } }))).toBe('new');
  });
  it('falls back to the cookie, then to ?token= (EventSource)', () => {
    expect(extractToken(req({ cookies: { access_token: 'c' }, query: { token: 'q' } }))).toBe('c');
    expect(extractToken(req({ query: { token: 'q' } }))).toBe('q');
    expect(extractToken(req())).toBeNull();
  });
});

describe('sectionFor', () => {
  const admin = { id: 'a', role: UserRole.ADMIN } as any;
  const staff = { id: 's', role: UserRole.STAFF, staffRoleId: 'psychologist' } as any;
  it('reads the chosen section for admins only', () => {
    expect(sectionFor(admin, req({ headers: { 'x-section': 'principal' } }))).toBe('principal');
    expect(sectionFor(admin, req({ query: { section: 'counselor' } }))).toBe('counselor');
    expect(sectionFor(staff, req({ headers: { 'x-section': 'principal' } }))).toBeNull();
  });
  it('ignores junk', () => {
    expect(sectionFor(admin, req({ headers: { 'x-section': "x' OR 1=1" } }))).toBeNull();
    expect(sectionFor(admin, req())).toBeNull();
  });
});
