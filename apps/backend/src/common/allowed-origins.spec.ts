import { isOriginAllowed, originPolicy } from './allowed-origins';

describe('allowed origins', () => {
  const production = originPolicy({
    NODE_ENV: 'production',
    DASHBOARD_URL: 'https://feedbackschool.vercel.app/',
  } as NodeJS.ProcessEnv);

  it('allows the dashboard named in DASHBOARD_URL', () => {
    expect(isOriginAllowed('https://feedbackschool.vercel.app', production)).toBe(true);
  });

  it('refuses any other vercel.app site (anyone can publish one)', () => {
    expect(isOriginAllowed('https://evil.vercel.app', production)).toBe(false);
    expect(isOriginAllowed('https://feedbackschool-git-x.vercel.app', production)).toBe(false);
    expect(isOriginAllowed('https://feedbackschool.vercel.app.evil.com', production)).toBe(false);
  });

  it('refuses localhost in production', () => {
    expect(isOriginAllowed('http://localhost:3000', production)).toBe(false);
  });

  it('allows requests without an Origin header (Telegram webhook, server-to-server)', () => {
    expect(isOriginAllowed(undefined, production)).toBe(true);
  });

  it('reads CORS_ORIGIN as a comma-separated list and ignores junk', () => {
    const policy = originPolicy({
      NODE_ENV: 'production',
      CORS_ORIGIN: ' https://a.example.uz , not a url, https://b.example.uz/path',
    } as NodeJS.ProcessEnv);
    expect([...policy.origins].sort()).toEqual(['https://a.example.uz', 'https://b.example.uz']);
  });

  it('allows localhost on any port during development', () => {
    const dev = originPolicy({ NODE_ENV: 'development' } as NodeJS.ProcessEnv);
    expect(isOriginAllowed('http://localhost:3005', dev)).toBe(true);
    expect(isOriginAllowed('http://127.0.0.1:3000', dev)).toBe(true);
    expect(isOriginAllowed('https://evil.vercel.app', dev)).toBe(false);
  });
});
