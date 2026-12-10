import { Context, MiddlewareFn } from 'grammy';
import { Prisma } from '@prisma/client';
import { UsersService } from '../../users/users.service';

const SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const PRUNE_INTERVAL_MS = 10 * 60 * 1000;

/**
 * Per-user session middleware for a single backend replica.
 * - `sessions` is the only in-memory copy; idle entries are pruned after 2 h.
 * - Updates from the same Telegram user are serialized; different users run concurrently.
 * - PostgreSQL stores flow metadata only (never message text) and is written only when data changed.
 */
export function persistentSession<T extends { state: string }>(
  namespace: string,
  sessions: Map<number, T>,
  users: UsersService,
): MiddlewareFn<Context> {
  const tails = new Map<number, Promise<void>>();
  const meta = new Map<number, { hash: string; touchedAt: number }>();

  setInterval(() => {
    const cutoff = Date.now() - SESSION_TTL_MS;
    for (const [id, entry] of meta) {
      if (entry.touchedAt < cutoff && !tails.has(id)) {
        meta.delete(id);
        sessions.delete(id);
      }
    }
  }, PRUNE_INTERVAL_MS).unref();

  return async (ctx, next) => {
    if (!ctx.from || ctx.chat?.type !== 'private') return;
    const id = ctx.from.id;
    const key = `${namespace}:${id}`;

    const previous = tails.get(id) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => (release = resolve));
    tails.set(id, current);
    await previous;

    try {
      let entry = meta.get(id);
      if (!entry) {
        const stored = await users.loadBotSession(key).catch(() => null);
        if (stored && typeof stored === 'object' && 'state' in stored) {
          sessions.set(id, stored as unknown as T);
        }
        entry = { hash: stored ? JSON.stringify(stored) : '', touchedAt: 0 };
      }

      await next();

      const data = sessions.get(id);
      if (data) {
        const hash = JSON.stringify(data);
        if (hash !== entry.hash) {
          void users.saveBotSession(key, data as unknown as Prisma.InputJsonValue).catch(() => {});
        }
        meta.set(id, { hash, touchedAt: Date.now() });
      }
    } finally {
      release();
      if (tails.get(id) === current) tails.delete(id);
    }
  };
}
