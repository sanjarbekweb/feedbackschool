import { createHmac } from 'crypto';
import { INIT_DATA_MAX_AGE_SECONDS, verifyTelegramInitData } from './telegram-init-data';

const BOT_TOKEN = '123456:test-token';
const NOW = 1_800_000_000;

/** Builds initData the way Telegram does, signed with the given token. */
function signInitData(fields: Record<string, string>, token = BOT_TOKEN) {
  const check = Object.entries(fields).map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(token).digest();
  const hash = createHmac('sha256', secret).update(check).digest('hex');
  return new URLSearchParams({ ...fields, hash }).toString();
}

const fields = (overrides: Record<string, string> = {}) => ({
  auth_date: String(NOW - 10),
  query_id: 'AAE',
  user: JSON.stringify({ id: 4242, first_name: 'Ali' }),
  ...overrides,
});

describe('verifyTelegramInitData', () => {
  it('returns the Telegram user ID for data signed with our bot token', () => {
    expect(verifyTelegramInitData(signInitData(fields()), BOT_TOKEN, NOW)).toBe('4242');
  });

  it('rejects data signed with another bot token', () => {
    expect(verifyTelegramInitData(signInitData(fields(), '999:other'), BOT_TOKEN, NOW)).toBeNull();
  });

  it('rejects data changed after signing (e.g. a swapped user ID)', () => {
    const tampered = signInitData(fields()).replace('4242', '4243');
    expect(verifyTelegramInitData(tampered, BOT_TOKEN, NOW)).toBeNull();
  });

  it('rejects old launch data', () => {
    const old = signInitData(fields({ auth_date: String(NOW - INIT_DATA_MAX_AGE_SECONDS - 1) }));
    expect(verifyTelegramInitData(old, BOT_TOKEN, NOW)).toBeNull();
  });

  it('rejects missing hash, missing user and garbage', () => {
    expect(verifyTelegramInitData('auth_date=1&user=%7B%7D', BOT_TOKEN, NOW)).toBeNull();
    expect(verifyTelegramInitData(signInitData(fields({ user: 'not json' })), BOT_TOKEN, NOW)).toBeNull();
    expect(verifyTelegramInitData('hash=zz', BOT_TOKEN, NOW)).toBeNull();
  });
});
