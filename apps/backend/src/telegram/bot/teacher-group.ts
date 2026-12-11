import { Api, Context } from 'grammy';
import { Logger } from '@nestjs/common';
import { telegramName } from './student-profile';

/** Member statuses that count as "in the group". `restricted` members may still be in it (is_member). */
const IN_GROUP = new Set(['creator', 'administrator', 'member']);
const TTL_MS = 10 * 60_000;

/** Where the group's member list is kept (UsersService, table `group_members`). */
export interface GroupMemberStore {
  isGroupMember(telegramId: string): Promise<boolean>;
  saveGroupMembers(members: { telegramId: string; name?: string | null; isAdmin?: boolean }[]): Promise<void>;
  removeGroupMember(telegramId: string): Promise<void>;
  resetGroupAdmins(keep: string[]): Promise<void>;
}

/**
 * The school's teachers' Telegram group (TEACHERS_CHAT_ID; unset = off; owner, 2026-12-11).
 * Anyone in it is treated as a teacher the first time they write, so the bot skips "Siz kimsiz?".
 *
 * The bot keeps one list of known members in the database (owner, 2026-12-11: "take them to one list so
 * you don't have to check every time"). Telegram does not let bots download a group's member list, so it
 * is built from what the bot can see: the group's admins on every start, join and leave messages, anyone
 * who writes in the group while the bot can see it, and every positive check. Unknown people are still
 * checked once with `getChatMember`. Never reads or stores the group's messages.
 */
export class TeacherGroup {
  private readonly logger = new Logger(TeacherGroup.name);
  private readonly cache = new Map<number, { isTeacher: boolean; expiresAt: number }>();
  readonly chatId?: number;

  constructor(
    private readonly api: Api,
    chatId?: string,
    private readonly store?: GroupMemberStore,
  ) {
    const id = Number(chatId?.trim());
    if (chatId?.trim() && Number.isInteger(id) && id < 0) this.chatId = id;
    else if (chatId?.trim()) this.logger.warn('TEACHERS_CHAT_ID must be a group id such as -100… — teacher detection is off.');
  }

  get isEnabled() {
    return this.chatId !== undefined;
  }

  /** True when the person is in the teachers' group: memory, then the saved list, then one Telegram check. */
  async isTeacher(userId: number): Promise<boolean> {
    if (this.chatId === undefined) return false;
    const now = Date.now();
    const cached = this.cache.get(userId);
    if (cached && cached.expiresAt > now) return cached.isTeacher;
    const remember = (isTeacher: boolean) => {
      this.cache.set(userId, { isTeacher, expiresAt: now + TTL_MS });
      return isTeacher;
    };
    if (await this.store?.isGroupMember(String(userId)).catch(() => false)) return remember(true);
    try {
      const m = await this.api.getChatMember(this.chatId, userId);
      const isTeacher = IN_GROUP.has(m.status) || (m.status === 'restricted' && m.is_member);
      if (isTeacher) {
        void this.store?.saveGroupMembers([{ telegramId: String(userId), name: telegramName(m.user) }]).catch(() => {});
      }
      return remember(isTeacher);
    } catch {
      this.logger.warn('Could not check the teachers group; asking the person instead.');
      return false;
    }
  }

  /** Reads the group's admins (the school's leaders) into the list. Runs on every start; best effort. */
  async syncAdmins() {
    if (this.chatId === undefined || !this.store) return;
    try {
      const admins = (await this.api.getChatAdministrators(this.chatId)).filter((a) => !a.user.is_bot);
      const members = admins.map((a) => ({ telegramId: String(a.user.id), name: telegramName(a.user), isAdmin: true }));
      await this.store.resetGroupAdmins(members.map((m) => m.telegramId));
      await this.store.saveGroupMembers(members);
      this.logger.log(`Teachers group: ${members.length} admins listed.`);
    } catch {
      this.logger.warn('Could not read the teachers group admins.');
    }
  }

  /** A non-private update: if it comes from the teachers' group, update the member list. Never stores text. */
  async observe(ctx: Context) {
    if (this.chatId === undefined || !this.store || ctx.chat?.id !== this.chatId) return;
    const msg = ctx.message;
    const joined = [...(msg?.new_chat_members ?? []), ...(msg?.from ? [msg.from] : [])].filter((u) => !u.is_bot);
    const left = msg?.left_chat_member;
    try {
      if (left && !left.is_bot) {
        this.cache.delete(left.id);
        await this.store.removeGroupMember(String(left.id));
      }
      const fresh = joined.filter((u) => u.id !== left?.id);
      for (const u of fresh) this.cache.set(u.id, { isTeacher: true, expiresAt: Date.now() + TTL_MS });
      await this.store.saveGroupMembers(fresh.map((u) => ({ telegramId: String(u.id), name: telegramName(u) })));
    } catch {
      this.logger.warn('Could not update the teachers group list.');
    }
  }
}
