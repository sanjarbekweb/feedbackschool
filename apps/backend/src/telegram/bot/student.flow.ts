import { Composer, Context, InlineKeyboard, Keyboard } from 'grammy';
import { Logger } from '@nestjs/common';
import { ConversationCategory, ConversationStatus, PersonKind, SenderType, UserRole } from '@psychology/types';
import { ConversationsService } from '../../conversations/conversations.service';
import { MessagesService } from '../../messages/messages.service';
import { UsersService } from '../../users/users.service';
import { BotSession, BotState } from '../types/session';
import { BotKit, escapeHtml } from './kit';
import type { StaffContext } from './staff.flow';
import { TeacherGroup } from './teacher-group';
import { BTN, CATEGORY, COMMON, ROLE_ORDER, S, category, labels, roleLabel, studentStatus, when } from './texts';
import {
  PersonProfile, ProfileStep, describePerson, kindOf, missingStep, parseClassName, parseFullName, questions, stepAfter, telegramName,
} from './student-profile';

/** Per-person flood guard: at most `limit` sends per `windowMs` (in memory; one replica). */
class SendLimit {
  private readonly hits = new Map<number, number[]>();
  constructor(private readonly limit: number, private readonly windowMs: number) {}
  take(id: number) {
    const now = Date.now();
    const recent = (this.hits.get(id) ?? []).filter((t) => now - t < this.windowMs);
    const ok = recent.length < this.limit;
    if (ok) recent.push(now);
    this.hits.set(id, recent);
    return ok;
  }
}

const mainMenu = (asParent = false) => {
  const kb = new Keyboard().text(BTN.write).row().text(BTN.myMessages).text(BTN.help);
  return (asParent ? kb.row().text(BTN.toStaff) : kb).resized().persistent();
};
const cancelOnly = () => new InlineKeyboard().text(BTN.cancel, 'student:cancel');
const PROFILE_STATES = new Set([BotState.AWAITING_NAME, BotState.AWAITING_CHILD_NAME, BotState.AWAITING_CLASS]);

/** Everything a student, parent or teacher (anyone who is not staff) can do in the bot. */
export class StudentFlow {
  private readonly logger = new Logger(StudentFlow.name);
  /** Each new case notifies every member of a role, so new cases are limited harder than replies. */
  private readonly newCases = new SendLimit(5, 30 * 60_000);
  private readonly followups = new SendLimit(30, 10 * 60_000);

  constructor(
    private readonly kit: BotKit,
    private readonly conversationsService: ConversationsService,
    private readonly messagesService: MessagesService,
    private readonly usersService: UsersService,
    private readonly teachers?: TeacherGroup,
  ) {}

  register(c: Composer<Context>) {
    const { kit } = this;
    const home = async (ctx: Context) => {
      kit.ack(ctx);
      kit.reset(ctx.from!.id);
      await kit.render(ctx, this.asParent(ctx) ? S.parentWelcome : S.welcome, this.menu(ctx), { forceNew: true });
    };

    c.command('start', home);
    c.hears(labels('asParent'), home); // a staff member just switched to writing as a parent
    c.command('help', (ctx) => this.help(ctx));
    c.hears(labels('cancel'), home);
    c.hears(labels('write'), (ctx) => this.sendRecipients(ctx));
    c.hears(labels('myMessages'), (ctx) => this.sendList(ctx, 1));
    c.hears(labels('help'), (ctx) => this.help(ctx));

    const button = (t: string | RegExp, h: Parameters<BotKit['button']>[2]) => kit.button(c, t, h);
    button('student:noop', async () => {});
    button('student:profile', (ctx) => this.editProfile(ctx));
    button(/^student:kind:(STUDENT|PARENT|TEACHER)$/, (ctx, m) => this.chooseKind(ctx, m[1] as PersonKind));
    c.callbackQuery(['student:home', 'student:cancel'], home);
    button('student:action:compose', (ctx) => this.sendRecipients(ctx));
    button('student:list', (ctx) => this.sendList(ctx, 1));
    button(/^student:page:(\d+)$/, (ctx, m) => this.sendList(ctx, +m[1] || 1));
    button(/^student:case:(.+)$/, (ctx, m) => this.sendChat(ctx, m[1]));
    button(/^student:history:([^:]+):(\d+)$/, (ctx, m) => this.sendChat(ctx, m[1], Math.max(1, +m[2])));
    button(/^student:reply:(.+)$/, (ctx, m) => this.startFollowup(ctx, m[1]));

    c.callbackQuery(/^recipient:(.+)$/, (ctx) => this.chooseRecipient(ctx, ctx.match[1]!));
    c.callbackQuery(/^cat:(.+)$/, (ctx) => this.chooseCategory(ctx, ctx.match[1] as ConversationCategory));

    // Buttons from older bot versions or staff screens: just acknowledge.
    c.on('callback_query:data', (ctx) => kit.ack(ctx));

    c.on('message', async (ctx) => {
      const session = kit.session(ctx.from.id);
      if (session.state === BotState.AWAITING_KIND) {
        await this.askKind(ctx, S.pickKind);
        return;
      }
      if (PROFILE_STATES.has(session.state)) {
        const answer = await BotKit.readText(ctx, COMMON);
        if (answer) await this.saveProfileAnswer(ctx, session, answer);
        return;
      }
      const composing =
        session.state === BotState.AWAITING_INITIAL_MESSAGE || session.state === BotState.AWAITING_FOLLOWUP_MESSAGE;
      if (!composing) {
        await kit.render(ctx, S.idleHint, this.menu(ctx), { forceNew: true });
        return;
      }
      const text = await BotKit.readText(ctx, COMMON);
      if (!text) return;
      const initial = session.state === BotState.AWAITING_INITIAL_MESSAGE;
      if (!(initial ? this.newCases : this.followups).take(ctx.from.id)) {
        await ctx.reply(S.slowDown);
        return;
      }
      if (initial) await this.createConversation(ctx, session, text);
      else await this.sendFollowup(ctx, session, text);
    });
  }

  // ─── Helpers ────────────────────────────────────────────────────────────────

  /** A staff member writing as a parent (owner, 2026-12-11): they are always a parent here. */
  private asParent(ctx: Context) {
    return Boolean((ctx as StaffContext).staffUser && this.kit.session(ctx.from!.id).asParent);
  }

  private menu(ctx: Context) {
    return mainMenu(this.asParent(ctx));
  }

  /** Roles this person may write to. Staff writing as a parent do not see their own role: they could not be answered. */
  private async recipients(ctx: Context) {
    const roles = await this.usersService.listRoles(true);
    const own = this.asParent(ctx) ? (ctx as StaffContext).staffUser?.staffRoleId : undefined;
    return own ? roles.filter((r) => r.id !== own) : roles;
  }

  private student(ctx: Context) {
    return this.usersService.getOrCreateStudent(String(ctx.from!.id));
  }

  /** Recipient label such as "Psixolog", from the cached role list. */
  private async recipient(roleId?: string) {
    if (!roleId) return roleLabel('psychologist', 'Psixolog');
    const roles = await this.usersService.listRoles();
    return roleLabel(roleId, roles.find((r) => r.id === roleId)?.name);
  }

  /** Loads a conversation only if it belongs to this student; otherwise shows the same "not found". */
  private async ownConversation(ctx: Context, conversationId: string) {
    const [user, conv] = await Promise.all([
      this.student(ctx),
      this.kit.orNotFound(ctx, S.notFound, () => this.conversationsService.findOne(conversationId)),
    ]);
    if (!conv) return null;
    if (conv.studentId !== user.id) {
      await ctx.reply(S.notFound, { parse_mode: 'HTML' });
      return null;
    }
    return conv;
  }

  // ─── Screens ────────────────────────────────────────────────────────────────

  private async help(ctx: Context) {
    const user = await this.student(ctx);
    const kb = new InlineKeyboard().text(BTN.editProfile, 'student:profile');
    await this.kit.render(ctx, S.help(this.me(user)), kb, { forceNew: true });
  }

  // ─── Who is writing (staff see it; owner decisions 2026-12-10 and 2026-12-11) ─

  /** "Aziza Karimova, 7-B" / "Dilnoza Karimova · ota-ona (…)" / "Nodira Usmonova · o‘qituvchi", escaped. */
  private me(user: PersonProfile) {
    const who = describePerson(user);
    return who ? escapeHtml(who) : S.noProfile;
  }

  /** True when staff know who this is; otherwise asks the first missing question and remembers what to do next. */
  private async requireProfile(ctx: Context, after: NonNullable<BotSession['afterProfile']>) {
    let user: PersonProfile = await this.student(ctx);
    if (this.asParent(ctx)) user = await this.parentProfile(ctx, user);
    // Members of the teachers' group are teachers: skip "Siz kimsiz?". They can still change it in Yordam.
    else if (!kindOf(user) && (await this.teachers?.isTeacher(ctx.from!.id))) {
      user = await this.usersService.updateStudentProfile(String(ctx.from!.id), {
        kind: PersonKind.TEACHER, childName: null, className: null,
      });
    }
    user = await this.nameFromTelegram(ctx, user);
    const step = missingStep(user);
    if (!step) return true;
    this.kit.patch(ctx.from!.id, { afterProfile: after });
    const kind = kindOf(user);
    if (step === 'KIND' || !kind) await this.askKind(ctx);
    else await this.ask(ctx, kind, step, user);
    return false;
  }

  /**
   * Takes the name from the Telegram profile instead of asking (owner, 2026-12-11). `refresh` also replaces
   * a name already saved, so "Ma’lumotlarimni o‘zgartirish" picks up a changed Telegram name.
   */
  private async nameFromTelegram(ctx: Context, user: PersonProfile, refresh = false) {
    if (user.fullName && !refresh) return user;
    const name = telegramName(ctx.from);
    if (!name || name === user.fullName) return user;
    return this.usersService.updateStudentProfile(String(ctx.from!.id), { fullName: name });
  }

  /** Staff in parent mode are parents: set the kind, dropping answers that belonged to another kind. */
  private async parentProfile(ctx: Context, user: PersonProfile) {
    if (kindOf(user) === PersonKind.PARENT) return user;
    return this.usersService.updateStudentProfile(String(ctx.from!.id), { kind: PersonKind.PARENT, childName: null, className: null });
  }

  /** "Ma’lumotlarimni o‘zgartirish": start again from "Siz kimsiz?" (staff in parent mode: from the child). */
  private async editProfile(ctx: Context) {
    this.kit.reset(ctx.from!.id);
    if (!this.asParent(ctx)) return this.askKind(ctx);
    const user = await this.nameFromTelegram(ctx, await this.parentProfile(ctx, await this.student(ctx)), true);
    const [step] = questions(PersonKind.PARENT, ctx.from);
    await this.ask(ctx, PersonKind.PARENT, step ?? 'CHILD_NAME', user);
  }

  private async askKind(ctx: Context, text: string = S.askKind) {
    this.kit.patch(ctx.from!.id, { state: BotState.AWAITING_KIND });
    const kb = new InlineKeyboard();
    for (const kind of Object.values(PersonKind)) kb.text(BTN.kind[kind], `student:kind:${kind}`).row();
    await this.kit.render(ctx, text, kb.text(BTN.cancel, 'student:cancel'));
  }

  private async chooseKind(ctx: Context, kind: PersonKind) {
    const session = this.kit.session(ctx.from!.id);
    if (session.state !== BotState.AWAITING_KIND || this.asParent(ctx)) return;
    const editing = !session.afterProfile;
    // Answers that do not belong to the new kind are dropped; the rest are re-asked when editing.
    let user: PersonProfile = await this.usersService.updateStudentProfile(String(ctx.from!.id), {
      kind,
      ...(kind !== PersonKind.PARENT && { childName: null }),
      ...(kind === PersonKind.TEACHER && { className: null }),
    });
    user = await this.nameFromTelegram(ctx, user, editing);
    const step = editing ? questions(kind, ctx.from)[0] : missingStep(user);
    if (!step || step === 'KIND') return this.finishProfile(ctx, session, user);
    await this.ask(ctx, kind, step, user);
  }

  private static readonly STATE: Record<ProfileStep, BotState> = {
    NAME: BotState.AWAITING_NAME,
    CHILD_NAME: BotState.AWAITING_CHILD_NAME,
    CLASS: BotState.AWAITING_CLASS,
  };

  private async ask(ctx: Context, kind: PersonKind, step: ProfileStep, user: PersonProfile) {
    this.kit.patch(ctx.from!.id, { state: StudentFlow.STATE[step] });
    const steps = questions(kind, ctx.from);
    if (!steps.includes(step)) steps.unshift(step);
    const n = steps.length > 1 ? `${steps.indexOf(step) + 1}/${steps.length} · ` : '';
    const name = escapeHtml(user.fullName ?? '');
    const text =
      step === 'NAME' ? S.askName(n, kind)
      : step === 'CHILD_NAME' ? S.askChildName(n, name)
      : kind === PersonKind.PARENT ? S.askChildClass(n, escapeHtml(user.childName ?? ''))
      : S.askClass(n, name);
    await this.kit.render(ctx, text, cancelOnly());
  }

  private async saveProfileAnswer(ctx: Context, session: BotSession, answer: string) {
    const step = (Object.keys(StudentFlow.STATE) as ProfileStep[]).find((k) => StudentFlow.STATE[k] === session.state);
    const current = await this.student(ctx);
    const kind = kindOf(current);
    if (!step || !kind) return this.askKind(ctx);

    const value = step === 'CLASS' ? parseClassName(answer) : parseFullName(answer);
    if (!value) {
      await this.kit.render(ctx, step === 'CLASS' ? S.badClass : S.badName, cancelOnly());
      return;
    }
    const field = step === 'NAME' ? 'fullName' : step === 'CHILD_NAME' ? 'childName' : 'className';
    const user = await this.usersService.updateStudentProfile(String(ctx.from!.id), { [field]: value });
    const next = stepAfter(kind, step);
    if (next) return this.ask(ctx, kind, next, user);
    await this.finishProfile(ctx, session, user);
  }

  /** All questions answered: carry on with what the person was doing, or confirm the change. */
  private async finishProfile(ctx: Context, session: BotSession, user: PersonProfile) {
    const after = session.afterProfile;
    this.kit.reset(ctx.from!.id);
    if (after === 'compose') return this.sendRecipients(ctx);
    if (after?.startsWith('reply:')) return this.startFollowup(ctx, after.slice('reply:'.length));
    await this.kit.render(ctx, S.profileSaved(this.me(user)), this.menu(ctx), { forceNew: true });
  }

  private async sendRecipients(ctx: Context) {
    if (!ctx.from) return;
    if (!(await this.requireProfile(ctx, 'compose'))) return;
    this.kit.reset(ctx.from.id);
    const roles = await this.recipients(ctx);
    if (!roles.length) {
      await this.kit.render(ctx, S.noRecipients, this.menu(ctx), { forceNew: true });
      return;
    }
    const rank = (id: string) => (ROLE_ORDER.includes(id) ? ROLE_ORDER.indexOf(id) : ROLE_ORDER.length);
    const kb = new InlineKeyboard();
    for (const role of [...roles].sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name))) {
      kb.text(roleLabel(role.id, role.name), `recipient:${role.id}`).row();
    }
    await this.kit.render(ctx, S.chooseRecipient, kb.text(BTN.cancel, 'student:cancel'));
  }

  private async chooseRecipient(ctx: Context, roleId: string) {
    const roles = await this.recipients(ctx);
    const role = roles.find((r) => r.id === roleId);
    if (!role) return this.kit.ack(ctx, S.recipientGone, true);
    this.kit.ack(ctx);
    this.kit.patch(ctx.from!.id, { state: BotState.AWAITING_CATEGORY, recipientRoleId: roleId });
    const kb = new InlineKeyboard();
    for (const [key, label] of Object.entries(CATEGORY)) kb.text(label, `cat:${key}`).row();
    kb.text(BTN.back, 'student:action:compose').text(BTN.cancel, 'student:cancel');
    await this.kit.render(ctx, S.chooseCategory(roleLabel(role.id, role.name)), kb);
  }

  private async chooseCategory(ctx: Context, cat: ConversationCategory) {
    const session = this.kit.session(ctx.from!.id);
    if (!(cat in CATEGORY) || !session.recipientRoleId) return this.kit.ack(ctx, S.pickRecipientFirst, true);
    this.kit.ack(ctx);
    const to = await this.recipient(session.recipientRoleId);
    this.kit.patch(ctx.from!.id, { state: BotState.AWAITING_INITIAL_MESSAGE, selectedCategory: cat, activeLabel: to });
    await this.kit.render(ctx, S.writeMessage(to, category(cat)), cancelOnly());
  }

  private async sendList(ctx: Context, page: number) {
    if (!ctx.from) return;
    this.kit.reset(ctx.from.id);
    const user = await this.student(ctx);
    const [result, roles] = await Promise.all([
      this.conversationsService.findAll({ page, limit: 6 }, { id: user.id, role: UserRole.STUDENT, telegramId: user.telegramId }),
      this.usersService.listRoles(),
    ]);

    if (result.meta.total === 0) {
      await this.kit.render(ctx, S.emptyList, new InlineKeyboard().text(BTN.write, 'student:action:compose'));
      return;
    }

    const kb = new InlineKeyboard();
    for (const c of result.data) {
      const roleId = c.recipientRoleId;
      const to = roleId ? roleLabel(roleId, roles.find((r) => r.id === roleId)?.name) : '';
      kb.text(`${to} · ${category(c.category)} · ${studentStatus(c.status).short}`, `student:case:${c.id}`).row();
    }
    BotKit.pagerRow(kb, 'student', 'student:page', result.meta.page, result.meta.totalPages);
    await this.kit.render(ctx, S.list(result.meta.total), kb.text(BTN.write, 'student:action:compose'));
  }

  private async sendChat(ctx: Context, conversationId: string, page = 1) {
    if (!ctx.from) return;
    const conv = await this.ownConversation(ctx, conversationId);
    if (!conv) return;
    const [history, to] = await Promise.all([
      this.messagesService.getMessages(conv.id, page, 6),
      this.recipient(conv.recipientRoleId),
    ]);

    let text = S.chatHeader(to, category(conv.category), studentStatus(conv.status));
    for (const msg of history.data) {
      const who = msg.senderType === SenderType.STUDENT ? S.you : `<b>${to}</b>`;
      text += `\n${who} · <i>${when(msg.createdAt)}</i>\n${escapeHtml(msg.content)}\n`;
    }
    if (conv.status === ConversationStatus.CLOSED) text += `\n${S.closed}`;

    const kb = BotKit.historyRow(new InlineKeyboard(), 'student', conv.id, history.meta.page, history.meta.totalPages);
    if (conv.status !== ConversationStatus.CLOSED) kb.text(BTN.writeMore, `student:reply:${conv.id}`).row();
    await this.kit.render(ctx, text, kb.text(BTN.toMyMessages, 'student:list'));
  }

  private async startFollowup(ctx: Context, conversationId: string) {
    if (!ctx.from) return;
    const conv = await this.ownConversation(ctx, conversationId);
    if (!conv) return;
    if (conv.status === ConversationStatus.CLOSED) {
      await this.kit.render(ctx, S.closed, this.menu(ctx), { forceNew: true });
      return;
    }
    if (!(await this.requireProfile(ctx, `reply:${conv.id}`))) return;
    const to = await this.recipient(conv.recipientRoleId);
    this.kit.patch(ctx.from.id, {
      state: BotState.AWAITING_FOLLOWUP_MESSAGE,
      activeConversationId: conv.id,
      activeCaseId: conv.caseId,
      activeLabel: to,
    });
    await this.kit.render(ctx, S.writeFollowup(to), cancelOnly());
  }

  // ─── Sending ────────────────────────────────────────────────────────────────

  /** Persist and confirm in parallel: the student sees the confirmation immediately. */
  private async deliver(ctx: Context, save: () => Promise<unknown>, confirmation: string) {
    const saving = save().catch((error) => {
      this.logger.error('Student message was not saved.', error instanceof Error ? error.stack : error);
      return ctx.reply(S.sendFailed, { reply_markup: this.menu(ctx) }).catch(() => {});
    });
    await this.kit.render(ctx, confirmation, this.menu(ctx), { forceNew: true });
    await saving;
  }

  async createConversation(ctx: Context, session: BotSession, initialMessage: string) {
    if (!ctx.from) return;
    const { selectedCategory, recipientRoleId, activeLabel } = session;
    const updateId = ctx.update?.update_id;
    this.kit.reset(ctx.from.id);
    await this.deliver(
      ctx,
      () =>
        this.conversationsService.createConversation(
          {
            studentTelegramId: String(ctx.from!.id),
            recipientRoleId,
            category: selectedCategory || ConversationCategory.GENERAL,
            initialMessage,
          },
          updateId === undefined ? undefined : `bot:${updateId}`,
        ),
      S.sent(activeLabel ?? (await this.recipient(recipientRoleId))),
    );
  }

  async sendFollowup(ctx: Context, session: BotSession, content: string) {
    if (!ctx.from || !session.activeConversationId) return;
    const { activeConversationId, activeLabel } = session;
    const updateId = ctx.update?.update_id;
    this.kit.reset(ctx.from.id);
    await this.deliver(
      ctx,
      async () => {
        const user = await this.student(ctx);
        return this.messagesService.addMessage(
          activeConversationId,
          { content },
          { id: user.id, role: UserRole.STUDENT, telegramId: user.telegramId },
          updateId === undefined ? undefined : `bot:${updateId}`,
        );
      },
      S.followupSent(activeLabel ?? 'Xodim'),
    );
  }
}
