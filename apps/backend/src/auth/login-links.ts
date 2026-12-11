import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';

const TTL_MS = 5 * 60_000;

/**
 * One-time sign-in links the bot sends to staff ("Brauzerda ochish"), so nobody types a password
 * (owner, 2026-12-11). A code is random, lives 5 minutes, works once, and reaches only the staff
 * member's own Telegram chat. Kept in memory: the bot and the API are one process (one replica);
 * a restart only voids unused links. The code travels in the URL fragment, so it never reaches
 * Vercel's or Railway's request logs; the page posts it to `POST /api/auth/link`.
 */
@Injectable()
export class LoginLinks {
  private readonly codes = new Map<string, { userId: string; expiresAt: number }>();

  issue(userId: string): string {
    const now = Date.now();
    for (const [code, entry] of this.codes) if (entry.expiresAt <= now) this.codes.delete(code);
    const code = randomBytes(24).toString('base64url');
    this.codes.set(code, { userId, expiresAt: now + TTL_MS });
    return code;
  }

  /** The user the code was issued to, or null. The code is spent either way. */
  redeem(code: string): string | null {
    const entry = this.codes.get(code);
    this.codes.delete(code);
    return entry && entry.expiresAt > Date.now() ? entry.userId : null;
  }
}
