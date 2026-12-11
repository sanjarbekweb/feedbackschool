import { Api } from 'grammy';
import { Logger } from '@nestjs/common';

/** Member statuses that count as "in the group". `restricted` members may still be in it (is_member). */
const IN_GROUP = new Set(['creator', 'administrator', 'member']);
const TTL_MS = 10 * 60_000;

/**
 * The school's teachers' Telegram group (TEACHERS_CHAT_ID; unset = off; owner, 2026-12-11).
 * Anyone in it is treated as a teacher the first time they write, so the bot skips "Siz kimsiz?".
 * Only answers "is this person in the group?"; never reads the group's messages.
 * Best effort: any Telegram error means "not known", and the bot asks the normal question.
 */
export class TeacherGroup {
  private readonly logger = new Logger(TeacherGroup.name);
  private readonly cache = new Map<number, { isTeacher: boolean; expiresAt: number }>();
  readonly chatId?: number;

  constructor(
    private readonly api: Api,
    chatId?: string,
  ) {
    const id = Number(chatId?.trim());
    if (chatId?.trim() && Number.isInteger(id) && id < 0) this.chatId = id;
    else if (chatId?.trim()) this.logger.warn('TEACHERS_CHAT_ID must be a group id such as -100… — teacher detection is off.');
  }

  get isEnabled() {
    return this.chatId !== undefined;
  }

  /** True when the person is in the teachers' group. Cached 10 min, "no" included. */
  async isTeacher(userId: number): Promise<boolean> {
    if (this.chatId === undefined) return false;
    const now = Date.now();
    const cached = this.cache.get(userId);
    if (cached && cached.expiresAt > now) return cached.isTeacher;
    try {
      const m = await this.api.getChatMember(this.chatId, userId);
      const isTeacher = IN_GROUP.has(m.status) || (m.status === 'restricted' && m.is_member);
      this.cache.set(userId, { isTeacher, expiresAt: now + TTL_MS });
      return isTeacher;
    } catch {
      this.logger.warn('Could not check the teachers group; asking the person instead.');
      return false;
    }
  }
}
