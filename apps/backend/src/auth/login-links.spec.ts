import { LoginLinks } from './login-links';

describe('LoginLinks (bot "Brauzerda ochish")', () => {
  it('signs in once, then the code is spent', () => {
    const links = new LoginLinks();
    const code = links.issue('staff-1');
    expect(code).toMatch(/^[\w-]{32}$/);
    expect(links.redeem(code)).toBe('staff-1');
    expect(links.redeem(code)).toBeNull();
  });

  it('expires after 5 minutes and rejects unknown codes', () => {
    jest.useFakeTimers();
    const links = new LoginLinks();
    const code = links.issue('staff-1');
    jest.advanceTimersByTime(5 * 60_000 + 1);
    expect(links.redeem(code)).toBeNull();
    expect(links.redeem('x'.repeat(32))).toBeNull();
    jest.useRealTimers();
  });

  it('gives every link its own code', () => {
    const links = new LoginLinks();
    expect(links.issue('a')).not.toBe(links.issue('a'));
  });
});
