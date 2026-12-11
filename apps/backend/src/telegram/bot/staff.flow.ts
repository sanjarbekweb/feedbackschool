import { Composer, Context, InlineKeyboard, Keyboard } from 'grammy';
import { Logger } from '@nestjs/common';
import { ConversationStatus, CurrentUser, PersonKind, SenderType, UserRole } from '@psychology/types';
import { ConversationsService } from '../../conversations/conversations.service';
import { MessagesService } from '../../messages/messages.service';
import { UsersService } from '../../users/users.service';
import { BotSession, BotState } from '../types/session';
import { BotKit, escapeHtml } from './kit';
import { PanelButton } from './panel-button';
import { describePerson, kindOf } from './student-profile';
import { BTN, COMMON, T, ago, category, labels, preview, roleLabel, staffStatus, when } from './texts';

export type StaffContext = Context & { staffUser?: CurrentUser };
type Filter = 'UNANSWERED' | 'ANSWERED' | 'ALL';

const FILTER_BUTTONS: Record<Filter, string[]> = {
  UNANSWERED: labels('waiting'),
  ALL: labels('all'),
  ANSWERED: labels('answered'),
};

const mainMenu = () =>
  new Keyboard().text(BTN.openPanel).row().text(BTN.waiting).row().text(BTN.all).text(BTN.answered).row().text(BTN.asParent).resized().persistent();

/** Everything a teacher, the director or an admin can do in the bot. */
export class StaffFlow {
  private readonly logger = new Logger(StaffFlow.name);

  constructor(
    private readonly kit: BotKit,
    private readonly conversationsService: ConversationsService,
    private readonly messagesService: MessagesService,
    private readonly usersService: UsersService,
    private readonly panel: PanelButton,
  ) {}

  private staff(ctx: Context): CurrentUser {
    const user = (ctx as StaffContext).staffUser;
    if (!user) throw new Error('Authenticated staff context is missing.');
    return user;
  }

  register(c: Composer<Context>) {
    const { kit } = this;
    const home = async (ctx: Context) => {
      kit.ack(ctx);
      kit.reset(ctx.from!.id);
      // Re-applied on every /start, so a newly added staff member gets the Panel button at once.
      void this.panel.show(ctx.from!.id);
      await this.sendHome(ctx);
    };
    const cancel = async (ctx: Context) => {
      kit.ack(ctx);
      const activeId = kit.session(ctx.from!.id).activeConversationId;
      kit.reset(ctx.from!.id);
      if (activeId) await this.sendCase(ctx, activeId);
      else await this.sendHome(ctx);
    };

    c.command('start', home);
    c.command('panel', (ctx) => this.sendPanel(ctx));
    c.hears(BTN.openPanel, (ctx) => this.sendPanel(ctx));
    for (const [filter, labels] of Object.entries(FILTER_BUTTONS)) {
      c.hears(labels, async (ctx) => {
        kit.reset(ctx.from!.id);
        await this.sendList(ctx, filter as Filter, 1);
      });
    }
    c.hears(labels('cancel'), cancel);
    c.hears(labels('toStaff'), home); // back from writing as a parent

    const button = (t: string | RegExp, h: Parameters<BotKit['button']>[2]) => kit.button(c, t, h);
    button('staff:noop', async () => {});
    c.callbackQuery('staff:home', home);
    c.callbackQuery('staff:cancel', cancel);
    button(/^staff:filter:(\w+)$/, (ctx, m) => this.sendList(ctx, m[1] as Filter, 1));
    button(/^staff:page:(\w+):(\d+)$/, (ctx, m) => this.sendList(ctx, m[1] as Filter, +m[2] || 1));
    button(/^staff:case:(.+)$/, (ctx, m) => this.sendCase(ctx, m[1]));
    button(/^staff:history:([^:]+):(\d+)$/, (ctx, m) => this.sendCase(ctx, m[1], Math.max(1, +m[2])));
    button(/^staff:action:respond:(.+)$/, (ctx, m) => this.startReply(ctx, m[1]));
    // Status buttons acknowledge after saving, so the confirmation toast can say what happened.
    c.callbackQuery(/^staff:action:mark_answered:(.+)$/, (ctx) => this.setStatus(ctx, ctx.match[1]!, ConversationStatus.ANSWERED));
    c.callbackQuery(/^staff:action:close:(.+)$/, (ctx) => this.setStatus(ctx, ctx.match[1]!, ConversationStatus.CLOSED));
    button('staff:next', (ctx) => this.sendList(ctx, 'UNANSWERED', 1));
    // Buttons from the parent screens after switching back (student:* buttons switch to parent mode first).
    c.on('callback_query:data', (ctx) => kit.ack(ctx));

    c.on('message', async (ctx) => {
      const session = kit.session(ctx.from.id);
      if (session.state !== BotState.AWAITING_REPLY) {
        await this.sendHome(ctx);
        return;
      }
      const text = await BotKit.readText(ctx, COMMON);
      if (text) await this.sendReply(ctx, session, text);
    });
  }

  // ─── Screens ────────────────────────────────────────────────────────────────

  private async roleName(user: CurrentUser) {
    if (user.role === UserRole.ADMIN && !user.staffRoleId) return 'Administrator';
    const roles = await this.usersService.listRoles();
    return roleLabel(user.staffRoleId ?? '', roles.find((r) => r.id === user.staffRoleId)?.name ?? 'Xodim');
  }

  private async sendHome(ctx: Context) {
    const user = this.staff(ctx);
    const [role, waiting] = await Promise.all([
      this.roleName(user),
      this.conversationsService
        .findAll({ page: 1, limit: 1, status: ConversationStatus.UNANSWERED }, user)
        .then((r) => r.meta.total),
    ]);
    const name = escapeHtml(user.displayName || ctx.from?.first_name || 'hurmatli xodim');
    await this.kit.render(ctx, T.welcome(name, role, waiting, this.panel.isEnabled), mainMenu(), { forceNew: true });
  }

  /** Opens the panel without a password: inside Telegram (signed launch data) or a one-time browser link. */
  private async sendPanel(ctx: Context) {
    if (!this.panel.url) {
      await ctx.reply(T.panelOff);
      return;
    }
    void this.panel.show(ctx.from!.id); // also restores the menu button
    const link = this.panel.loginLink(this.staff(ctx).id);
    const kb = new InlineKeyboard().webApp(BTN.panelInTelegram, this.panel.url);
    if (link) kb.row().url(BTN.panelInBrowser, link);
    await ctx.reply(T.panel(Boolean(link)), { parse_mode: 'HTML', reply_markup: kb });
  }

  private async sendList(ctx: Context, filter: Filter, page: number) {
    const status = filter === 'ALL' ? undefined : ConversationStatus[filter];
    // Waiting cases: oldest first, so nobody waits longest unnoticed.
    const sortBy = filter === 'UNANSWERED' ? 'oldest' : undefined;
    const result = await this.conversationsService.findAll({ page, limit: 6, status, sortBy }, this.staff(ctx));

    let text = T.listTitle[filter] ?? T.listTitle.ALL!;
    if (!result.meta.total) text += `\n\n${T.listEmpty[filter] ?? ''}`;
    for (const c of result.data) {
      text += `\n\n${T.listRow(c.caseId, category(c.category), ago(c.lastMessageAt || c.createdAt), staffStatus(c.status))}`;
    }
    if (result.meta.total) text += `\n\n${T.listFooter}`;

    const kb = new InlineKeyboard();
    result.data.forEach((c, i) => {
      kb.text(`${BTN.open} ${c.caseId}`, `staff:case:${c.id}`);
      if (i % 2 === 1) kb.row();
    });
    kb.row();
    BotKit.pagerRow(kb, 'staff', `staff:page:${filter}`, result.meta.page, result.meta.totalPages);
    await this.kit.render(ctx, text, kb.text(BTN.home, 'staff:home'));
  }

  private async sendCase(ctx: Context, conversationId: string, page = 1) {
    const user = this.staff(ctx);
    const conv = await this.kit.orNotFound(ctx, T.notFound, () => this.conversationsService.findOne(conversationId, user));
    if (!conv) return;
    const [history, role] = await Promise.all([this.messagesService.getMessages(conv.id, page, 6), this.roleName(user)]);
    const person = conv.student ?? {};
    const kind = kindOf(person);
    const who = describePerson(person);
    const author = T.author[kind ?? PersonKind.STUDENT];

    let text = T.caseHeader(conv.caseId, T.personLine(kind, who && escapeHtml(who)), category(conv.category), staffStatus(conv.status));
    for (const msg of history.data) {
      const by = msg.senderType === SenderType.STUDENT ? author : `<b>${role}</b>`;
      text += `\n${by} · <i>${when(msg.createdAt)}</i>\n${escapeHtml(msg.content)}\n`;
    }
    if (!history.data.length) text += `\n${T.noMessages}\n`;

    const kb = BotKit.historyRow(new InlineKeyboard(), 'staff', conv.id, history.meta.page, history.meta.totalPages);
    if (conv.status !== ConversationStatus.CLOSED) {
      kb.text(BTN.reply, `staff:action:respond:${conv.id}`).row();
      if (conv.status !== ConversationStatus.ANSWERED) kb.text(BTN.markAnswered, `staff:action:mark_answered:${conv.id}`);
      kb.text(BTN.close, `staff:action:close:${conv.id}`).row();
    }
    await this.kit.render(ctx, text, kb.text(BTN.toList, 'staff:filter:UNANSWERED'));
  }

  private async startReply(ctx: Context, conversationId: string) {
    const conv = await this.kit.orNotFound(ctx, T.notFound, () =>
      this.conversationsService.findOne(conversationId, this.staff(ctx)),
    );
    if (!conv) return;
    if (conv.status === ConversationStatus.CLOSED) {
      await this.kit.render(ctx, T.caseClosed, mainMenu(), { forceNew: true });
      return;
    }
    this.kit.patch(ctx.from!.id, { state: BotState.AWAITING_REPLY, activeConversationId: conv.id, activeCaseId: conv.caseId });

    const recent = await this.messagesService.getMessages(conv.id, 1, 6);
    const last = [...recent.data].reverse().find((m) => m.senderType === SenderType.STUDENT)?.content;
    await this.kit.render(
      ctx,
      T.writeReply(conv.caseId, last ? escapeHtml(preview(last, 300)) : undefined),
      new InlineKeyboard().text(BTN.cancel, 'staff:cancel'),
    );
  }

  // ─── Actions ────────────────────────────────────────────────────────────────

  async sendReply(ctx: Context, session: BotSession, content: string) {
    if (!session.activeConversationId) return;
    const staffUser = this.staff(ctx);
    const { activeConversationId, activeCaseId = '' } = session;
    const updateId = ctx.update?.update_id;
    this.kit.reset(ctx.from!.id);

    // Persist and confirm in parallel so the reply feels instant.
    const saving = this.messagesService
      .addMessage(activeConversationId, { content }, staffUser, updateId === undefined ? undefined : `bot:${updateId}`)
      .catch((error) => {
        this.logger.error('Staff reply was not saved.', error instanceof Error ? error.stack : error);
        return ctx.reply(T.replyFailed, { reply_markup: mainMenu() }).catch(() => {});
      });
    const next = new InlineKeyboard()
      .text(BTN.nextCase, 'staff:next')
      .text(BTN.fullChat, `staff:case:${activeConversationId}`);
    await this.kit.render(ctx, T.replySent(activeCaseId), next);
    await saving;
  }

  private async setStatus(ctx: Context, conversationId: string, status: ConversationStatus) {
    const done = await this.kit.orNotFound(ctx, T.notFound, () =>
      this.conversationsService.update(conversationId, { status }, this.staff(ctx)),
    );
    this.kit.ack(ctx, done ? T.statusSaved[status] : undefined);
    if (done) await this.sendCase(ctx, conversationId);
  }
}
