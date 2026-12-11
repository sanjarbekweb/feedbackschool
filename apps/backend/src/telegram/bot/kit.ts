import { Composer, Context, GrammyError, InlineKeyboard, Keyboard } from 'grammy';
import { NotFoundException } from '@nestjs/common';
import { UsersService } from '../../users/users.service';
import { BotSession, BotState } from '../types/session';
import { persistentSession } from '../utils/session-middleware';
import { splitTelegramText } from '../utils/telegram-text';
import { BTN } from './texts';

export type Markup = InlineKeyboard | Keyboard;
/** Regex capture groups of a button route (missing groups are empty strings). */
export type Match = [string, string, string];

export const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const idle = (): BotSession => ({ state: BotState.IDLE });

/**
 * Shared plumbing for both flows of the single bot: one session per user,
 * a single active bot message per chat, and safe sends.
 */
export class BotKit {
  readonly sessions = new Map<number, BotSession>();

  constructor(readonly usersService: UsersService) {}

  /** Session middleware; install once on the bot before any handler. */
  middleware() {
    return persistentSession('bot', this.sessions, this.usersService);
  }

  session(userId: number): BotSession {
    let s = this.sessions.get(userId);
    if (!s) this.sessions.set(userId, (s = idle()));
    return s;
  }

  patch(userId: number, data: Partial<BotSession>) {
    this.sessions.set(userId, { ...this.session(userId), ...data });
  }

  /** Back to idle, keeping the ids of messages we may need to clean up and a staff member's parent mode. */
  reset(userId: number) {
    const { botMessageIds, asParent } = this.session(userId);
    this.sessions.set(userId, { ...idle(), botMessageIds, ...(asParent && { asParent }) });
  }

  /** Switches a staff member between their staff screens and writing as a parent; drops any half-done step. */
  setParentMode(userId: number, asParent: boolean) {
    this.sessions.set(userId, { ...idle(), botMessageIds: this.session(userId).botMessageIds, ...(asParent && { asParent }) });
  }

  /** Registers an inline-button handler on `composer` that acknowledges the tap immediately. */
  button(composer: Composer<Context>, trigger: string | RegExp, handler: (ctx: Context, match: Match) => Promise<unknown>) {
    composer.callbackQuery(trigger, async (ctx) => {
      this.ack(ctx);
      const m = Array.isArray(ctx.match) ? ctx.match : [];
      await handler(ctx, [m[0] ?? '', m[1] ?? '', m[2] ?? '']);
    });
  }

  ack(ctx: Context, text?: string, showAlert = false) {
    if (ctx.callbackQuery) void ctx.answerCallbackQuery({ text, show_alert: showAlert }).catch(() => {});
  }

  /** Deletes the previous screen. Only messages this kit rendered are touched; notifications stay. */
  private cleanup(ctx: Context, session: BotSession) {
    const chatId = ctx.chat?.id;
    if (!chatId) return;
    const ids = session.botMessageIds ?? [];
    session.botMessageIds = [];
    for (const id of ids) void ctx.api.deleteMessage(chatId, id).catch(() => {});
  }

  /**
   * Shows `text` as the bot's single active message. When the user pressed a button on
   * the current screen it is edited in place (one API call). Buttons on a notification
   * open a new screen and leave the notification readable. Reply keyboards can't be
   * edited, so those always send a fresh message.
   */
  async render(ctx: Context, text: string, markup?: Markup, opts: { forceNew?: boolean } = {}) {
    if (!ctx.from) return;
    const session = this.session(ctx.from.id);
    const pressed = ctx.callbackQuery?.message;
    const ours = Boolean(pressed && session.botMessageIds?.includes(pressed.message_id));
    const editable = !opts.forceNew && ours && !(markup instanceof Keyboard);

    if (editable && pressed) {
      try {
        await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: markup as InlineKeyboard });
        session.botMessageIds = [pressed.message_id];
        return;
      } catch (err) {
        if (err instanceof GrammyError && err.description.includes('message is not modified')) return;
      }
    }

    this.cleanup(ctx, session);
    const chunks = splitTelegramText(text);
    const sent: number[] = [];
    try {
      for (const [i, chunk] of chunks.entries()) {
        const msg = await ctx.reply(chunk, {
          parse_mode: 'HTML',
          reply_markup: i === chunks.length - 1 ? markup : undefined,
        });
        sent.push(msg.message_id);
      }
    } catch (err) {
      if (err instanceof GrammyError && err.error_code === 403) return;
      throw err;
    } finally {
      session.botMessageIds = sent;
    }
  }

  /** Runs a lookup that may 404 and tells the user instead of failing silently. */
  async orNotFound<T>(ctx: Context, notFoundText: string, lookup: () => Promise<T>): Promise<T | null> {
    try {
      return await lookup();
    } catch (err) {
      if (!(err instanceof NotFoundException)) throw err;
      await ctx.reply(notFoundText, { parse_mode: 'HTML' }).catch(() => {});
      return null;
    }
  }

  /** History pagination: page 1 holds the newest messages. */
  static historyRow(kb: InlineKeyboard, prefix: string, id: string, page: number, totalPages: number) {
    if (page < totalPages) kb.text(BTN.older, `${prefix}:history:${id}:${page + 1}`);
    if (page > 1) kb.text(BTN.newer, `${prefix}:history:${id}:${page - 1}`);
    if (totalPages > 1) kb.row();
    return kb;
  }

  /** List pagination row: ◀️ 2/5 ▶️ */
  static pagerRow(kb: InlineKeyboard, prefix: string, route: string, page: number, totalPages: number) {
    if (totalPages <= 1) return kb;
    kb.text(page > 1 ? '◀️' : '·', page > 1 ? `${route}:${page - 1}` : `${prefix}:noop`)
      .text(`${page} / ${totalPages}`, `${prefix}:noop`)
      .text(page < totalPages ? '▶️' : '·',page < totalPages ? `${route}:${page + 1}` : `${prefix}:noop`)
      .row();
    return kb;
  }

  /** Validates incoming text; replies with the reason and returns null when it can't be sent. */
  static async readText(ctx: Context, texts: { textOnly: string; tooLong: (n: number) => string }): Promise<string | null> {
    const text = ctx.message?.text?.trim();
    if (!text) {
      await ctx.reply(texts.textOnly);
      return null;
    }
    if (text.length > 4000) {
      await ctx.reply(texts.tooLong(text.length));
      return null;
    }
    return text;
  }
}
