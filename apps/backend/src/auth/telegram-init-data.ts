import { createHmac, timingSafeEqual } from 'crypto';

/** How long a Mini App launch stays valid for signing in. Telegram issues fresh data on every open. */
export const INIT_DATA_MAX_AGE_SECONDS = 60 * 60;

/**
 * Checks the `initData` string Telegram gives a Mini App and returns the Telegram user ID,
 * or `null` when the signature is wrong, the data is too old, or no user is present.
 * Algorithm: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
export function verifyTelegramInitData(
  initData: string,
  botToken: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): string | null {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/.test(hash)) return null;
  params.delete('hash');

  const dataCheckString = [...params.entries()]
    .map(([key, value]) => `${key}=${value}`)
    .sort()
    .join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = createHmac('sha256', secret).update(dataCheckString).digest();
  if (!timingSafeEqual(expected, Buffer.from(hash, 'hex'))) return null;

  const authDate = Number(params.get('auth_date'));
  if (!Number.isFinite(authDate) || nowSeconds - authDate > INIT_DATA_MAX_AGE_SECONDS) return null;

  try {
    const user = JSON.parse(params.get('user') ?? 'null') as { id?: unknown } | null;
    return typeof user?.id === 'number' ? String(user.id) : null;
  } catch {
    return null;
  }
}
