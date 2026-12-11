import { Bot, Context, InlineKeyboard } from 'grammy';
import { CurrentUser, UserRole } from '@psychology/types';
import { ConversationsService } from '../../conversations/conversations.service';
import { MessagesService } from '../../messages/messages.service';
import { UsersService } from '../../users/users.service';
import { StaffReplyNotice, StaffCaseNotice } from '../../notifications/notifications.service';
import { BotKit, escapeHtml } from './kit';
import { PanelButton } from './panel-button';
import { TeacherGroup } from './teacher-group';
import { StaffContext, StaffFlow } from './staff.flow';
import { StudentFlow } from './student.flow';
import { BTN, COMMON, S, T, category, labels, preview, roleLabel } from './texts';

/** Telegram's hard limit is 4096; keep room for the header and markup. */
const NOTICE_BUDGET = 3500;

/**
 * The single school bot. Every private update is routed by who sent it:
 * active STAFF / ADMIN accounts get the staff flow, everyone else the student flow.
 */
export class SchoolBot {
  readonly kit: BotKit;
  readonly student: StudentFlow;
  readonly staff: StaffFlow;

  constructor(
    readonly bot: Bot<Context>,
    conversationsService: ConversationsService,
    messagesService: MessagesService,
    private readonly usersService: UsersService,
    readonly panel = new PanelButton(bot.api),
    teachers = new TeacherGroup(bot.api),
  ) {
    this.kit = new BotKit(usersService);
    this.student = new StudentFlow(this.kit, conversationsService, messagesService, usersService, teachers);
    this.staff = new StaffFlow(this.kit, conversationsService, messagesService, usersService, panel);

    // Group chats get no answers: the bot is a private help line. In the teachers' group it only notes who
    // joins, leaves or writes (ids and names, never the text), to keep the teacher list current.
    bot.use(async (ctx, next) => (ctx.chat?.type === 'private' ? next() : teachers.observe(ctx)));
    bot.command('id', (ctx) => ctx.reply(COMMON.myId(ctx.from!.id), { parse_mode: 'HTML' }));
    bot.use(this.kit.middleware());
    bot.use((ctx, next) => this.identify(ctx, next));
    bot.use((ctx, next) => this.chooseMode(ctx, next));
    const asStaff = (ctx: Context) => Boolean((ctx as StaffContext).staffUser) && !this.kit.session(ctx.from!.id).asParent;
    this.staff.register(bot.filter(asStaff));
    this.student.register(bot.filter((ctx) => !asStaff(ctx)));
  }

  /**
   * Staff who are also parents write through the student screens (owner, 2026-12-11).
   * "Ota-ona sifatida yozish" and any student button (e.g. on a reply to their own case) switch to parent mode;
   * "Xodim paneliga" and /start switch back. Everyone else is unaffected.
   */
  async chooseMode(ctx: Context, next: () => Promise<void>) {
    const id = ctx.from?.id;
    if (id && (ctx as StaffContext).staffUser) {
      const text = ctx.message?.text;
      const data = ctx.callbackQuery?.data;
      const asParent = Boolean(this.kit.session(id).asParent);
      const is = (key: Parameters<typeof labels>[0]) => Boolean(text && labels(key).includes(text));
      if (!asParent && (is('asParent') || data?.startsWith('student:'))) this.kit.setParentMode(id, true);
      else if (asParent && (is('toStaff') || text?.startsWith('/start'))) this.kit.setParentMode(id, false);
    }
    await next();
  }

  /** Attaches the staff identity (if any) to the context. One cached lookup per update. */
  async identify(ctx: Context, next: () => Promise<void>) {
    if (!ctx.from) return;
    const user = await this.usersService.findByTelegramId(String(ctx.from.id));
    if (user && (user.role === UserRole.STAFF || user.role === UserRole.ADMIN)) {
      if (!user.isActive) {
        void this.panel.hide(ctx.from.id);
        if (ctx.callbackQuery) this.kit.ack(ctx, COMMON.inactive, true);
        else await ctx.reply(COMMON.inactive);
        return;
      }
      (ctx as StaffContext).staffUser = user as CurrentUser;
    }
    await next();
  }

  // ─── Push notifications (called by the outbox) ───────────────────────────────

  /** Builds the student's "reply arrived" message: the reply text itself, signed with the role. */
  static studentNotice(n: StaffReplyNotice) {
    const from = roleLabel(n.roleId, n.roleName);
    const per = Math.max(200, Math.floor(NOTICE_BUDGET / Math.max(1, n.replies.length)));
    const replies = n.replies.map((r) => escapeHtml(preview(r, per)));
    const topic = category(n.category);
    return {
      text: replies.length ? S.replyArrived(from, replies, topic) : S.replyArrivedHidden(from, topic),
      keyboard: new InlineKeyboard()
        .text(BTN.reply, `student:reply:${n.conversationId}`)
        .text(BTN.fullChat, `student:case:${n.conversationId}`),
    };
  }

  /** Builds the staff "new case / student wrote again" message. Never contains the student's text. */
  static staffNotice(n: StaffCaseNotice) {
    const topic = category(n.category);
    return {
      text: n.isNew ? T.newCase(n.caseId, topic) : T.followup(n.caseId, topic),
      keyboard: new InlineKeyboard()
        .text(BTN.open, `staff:case:${n.conversationId}`)
        .text(BTN.reply, `staff:action:respond:${n.conversationId}`),
    };
  }
}
