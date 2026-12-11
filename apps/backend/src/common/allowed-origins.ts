/**
 * Which browser origins may call the API with the staff session (CORS with credentials, and the
 * anti-CSRF check on cookie-authenticated writes).
 *
 * Exact origins only: `CORS_ORIGIN` (comma-separated) plus the dashboard in `DASHBOARD_URL`.
 * Never a wildcard such as `*.vercel.app`: anyone can publish a site there, and a staff member who
 * opened it would hand it their session (review 2026-12-11). Outside production, localhost on any
 * port is allowed too, for local development.
 */
export interface OriginPolicy {
  origins: Set<string>;
  allowLocalhost: boolean;
}

export function originPolicy(env: NodeJS.ProcessEnv = process.env): OriginPolicy {
  const configured = [...(env.CORS_ORIGIN ?? '').split(','), env.DASHBOARD_URL ?? ''];
  const origins = new Set<string>();
  for (const value of configured) {
    const origin = toOrigin(value);
    if (origin) origins.add(origin);
  }
  return { origins, allowLocalhost: env.NODE_ENV !== 'production' };
}

/** `undefined` origin = not a cross-site browser request (Telegram, curl, same-origin): allowed. */
export function isOriginAllowed(origin: string | undefined, policy: OriginPolicy): boolean {
  if (!origin) return true;
  if (policy.origins.has(origin)) return true;
  if (!policy.allowLocalhost) return false;
  try {
    const { hostname } = new URL(origin);
    return hostname === 'localhost' || hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

function toOrigin(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
}
