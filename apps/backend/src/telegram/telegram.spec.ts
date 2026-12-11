import { Bot, Context } from 'grammy';
import { ConversationCategory, ConversationStatus, PersonKind, SenderType, UserRole } from '@psychology/types';
import { ConversationsService } from '../conversations/conversations.service';
import { MessagesService } from '../messages/messages.service';
import { UsersService } from '../users/users.service';
import { SchoolBot } from './bot/school.bot';
import { PanelButton } from './bot/panel-button';
import { TeacherGroup } from './bot/teacher-group';
import { BotState } from './types/session';
import { BTN } from './bot/texts';

describe('Unified school bot', () => {
  let schoolBot: SchoolBot;
  let conversationsService: jest.Mocked<ConversationsService>;
  let messagesService: jest.Mocked<MessagesService>;
  let usersService: jest.Mocked<UsersService>;
  let panel: jest.Mocked<PanelButton>;
  let teachers: { isTeacher: jest.Mock; observe: jest.Mock };

  const fakeCtx = (id: number, extra: Record<string, unknown> = {}): any => ({
    from: { id, first_name: 'Test' },
    chat: { id, type: 'private' },
    reply: jest.fn().mockResolvedValue({ message_id: 1 }),
    api: { deleteMessage: jest.fn().mockResolvedValue(true) },
    ...extra,
  });

  beforeEach(() => {
    conversationsService = {
      createConversation: jest.fn(),
      findAll: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
    } as any;
    messagesService = { getMessages: jest.fn(), addMessage: jest.fn() } as any;
    usersService = {
      findById: jest.fn(),
      findByTelegramId: jest.fn(),
      getOrCreateStudent: jest.fn(),
      updateStudentProfile: jest.fn(),
      listRoles: jest.fn().mockResolvedValue([{ id: 'psychologist', name: 'Psixolog' }]),
      loadBotSession: jest.fn().mockResolvedValue(null),
      saveBotSession: jest.fn().mockResolvedValue(undefined),
    } as any;
    panel = { show: jest.fn().mockResolvedValue(undefined), hide: jest.fn().mockResolvedValue(undefined), isEnabled: true } as any;
    teachers = { isTeacher: jest.fn().mockResolvedValue(false), observe: jest.fn().mockResolvedValue(undefined) };
    schoolBot = new SchoolBot(new Bot<Context>('123456:dummy-token'), conversationsService, messagesService, usersService, panel, teachers as any);
  });

  describe('group chats', () => {
    const update = (chat: Record<string, unknown>) => ({
      update_id: 1,
      message: { message_id: 1, date: 0, chat, from: { id: 55, is_bot: false, first_name: 'T' }, new_chat_members: [{ id: 56, is_bot: false, first_name: 'N' }] },
    });

    it('never answers in a group; only notes who joined the teachers group', async () => {
      const bot = schoolBot.bot;
      bot.botInfo = { id: 1, is_bot: true, first_name: 'Bot', username: 'test_bot' } as any;
      const send = jest.fn().mockResolvedValue({ message_id: 2 });
      bot.api.config.use((_prev, method, payload) => send(method, payload));
      await bot.handleUpdate(update({ id: -1001, type: 'supergroup', title: 'Teachers' }) as any);
      expect(send).not.toHaveBeenCalled();
      expect(usersService.findByTelegramId).not.toHaveBeenCalled();
      expect(teachers.observe).toHaveBeenCalledTimes(1);
    });
  });

  describe('teachers group (TEACHERS_CHAT_ID)', () => {
    const api = (status: string, extra: Record<string, unknown> = {}) =>
      ({ getChatMember: jest.fn().mockResolvedValue({ status, ...extra }) }) as any;

    it('is off unless a group id is set', async () => {
      const off = new TeacherGroup(api('member'));
      expect(off.isEnabled).toBe(false);
      expect(await off.isTeacher(1)).toBe(false);
      expect(new TeacherGroup(api('member'), '12345').isEnabled).toBe(false);
      expect(new TeacherGroup(api('member'), '-1001782414265').chatId).toBe(-1001782414265);
    });

    it('counts members, admins and the owner; not people who left or were removed', async () => {
      for (const s of ['member', 'administrator', 'creator']) expect(await new TeacherGroup(api(s), '-100').isTeacher(1)).toBe(true);
      expect(await new TeacherGroup(api('restricted', { is_member: true }), '-100').isTeacher(1)).toBe(true);
      for (const s of ['left', 'kicked']) expect(await new TeacherGroup(api(s), '-100').isTeacher(1)).toBe(false);
    });

    it('asks Telegram once per person in 10 minutes, and says "no" on errors', async () => {
      const a = api('member');
      const g = new TeacherGroup(a, '-100');
      await g.isTeacher(1);
      await g.isTeacher(1);
      expect(a.getChatMember).toHaveBeenCalledTimes(1);
      const broken = new TeacherGroup({ getChatMember: jest.fn().mockRejectedValue(new Error('403')) } as any, '-100');
      expect(await broken.isTeacher(1)).toBe(false);
    });
  });

  describe('Panel button (dashboard inside Telegram)', () => {
    it('only builds an HTTPS Mini App URL', () => {
      const api = {} as any;
      expect(new PanelButton(api, 'https://school.example/').url).toBe('https://school.example/tg');
      expect(new PanelButton(api, 'http://localhost:3000').url).toBeUndefined();
      expect(new PanelButton(api).url).toBeUndefined();
    });

    it('is set per chat, never globally', async () => {
      const api = { setChatMenuButton: jest.fn().mockResolvedValue(true) } as any;
      await new PanelButton(api, 'https://school.example').show(42);
      expect(api.setChatMenuButton).toHaveBeenCalledWith(expect.objectContaining({ chat_id: 42 }));
    });

    it('is removed when a disabled staff member writes to the bot', async () => {
      usersService.findByTelegramId.mockResolvedValue({ id: 's1', role: UserRole.STAFF, isActive: false } as any);
      await schoolBot.identify(fakeCtx(888), jest.fn());
      expect(panel.hide).toHaveBeenCalledWith(888);
    });
  });

  describe('routing by role', () => {
    it('marks active staff so the staff flow handles their updates', async () => {
      usersService.findByTelegramId.mockResolvedValue({ id: 's1', role: UserRole.STAFF, isActive: true } as any);
      const ctx = fakeCtx(777);
      const next = jest.fn();
      await schoolBot.identify(ctx, next);
      expect(next).toHaveBeenCalled();
      expect(ctx.staffUser.role).toBe(UserRole.STAFF);
    });

    it('sends students and unknown users to the student flow', async () => {
      for (const user of [null, { id: 'u1', role: UserRole.STUDENT, isActive: true }]) {
        usersService.findByTelegramId.mockResolvedValue(user as any);
        const ctx = fakeCtx(555);
        const next = jest.fn();
        await schoolBot.identify(ctx, next);
        expect(next).toHaveBeenCalled();
        expect(ctx.staffUser).toBeUndefined();
      }
    });

    it('stops a disabled staff account with an explanation', async () => {
      usersService.findByTelegramId.mockResolvedValue({ id: 's2', role: UserRole.STAFF, isActive: false } as any);
      const ctx = fakeCtx(888);
      const next = jest.fn();
      await schoolBot.identify(ctx, next);
      expect(next).not.toHaveBeenCalled();
      expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('o‘chirilgan'));
    });
  });

  describe('student flow', () => {
    it('creates a conversation and confirms with the recipient name', async () => {
      usersService.getOrCreateStudent.mockResolvedValue({ id: 'stu', telegramId: '99887766', role: UserRole.STUDENT } as any);
      conversationsService.createConversation.mockResolvedValue({ id: 'conv-1', caseId: '#A81F42' } as any);
      const ctx = fakeCtx(99887766);
      schoolBot.kit.patch(99887766, {
        state: BotState.AWAITING_INITIAL_MESSAGE,
        selectedCategory: ConversationCategory.ACADEMIC,
        recipientRoleId: 'psychologist',
        activeLabel: '🧠 Psixolog',
      });

      await schoolBot.student.createConversation(ctx, schoolBot.kit.session(99887766), 'Imtihon jadvali haqida savol.');

      expect(conversationsService.createConversation).toHaveBeenCalledWith(
        {
          studentTelegramId: '99887766',
          category: ConversationCategory.ACADEMIC,
          initialMessage: 'Imtihon jadvali haqida savol.',
          recipientRoleId: 'psychologist',
        },
        undefined,
      );
      expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('Xabaringiz yuborildi'), expect.any(Object));
      expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('🧠 Psixolog'), expect.any(Object));
      expect(schoolBot.kit.session(99887766).state).toBe(BotState.IDLE);
    });

    it('does not show another student’s conversation', async () => {
      usersService.getOrCreateStudent.mockResolvedValue({ id: 'me', telegramId: '111', role: UserRole.STUDENT } as any);
      conversationsService.findOne.mockResolvedValue({
        id: 'c-other',
        caseId: '#B99999',
        studentId: 'someone-else',
        category: ConversationCategory.PERSONAL,
        status: ConversationStatus.UNANSWERED,
      } as any);
      const ctx = fakeCtx(111);

      await (schoolBot.student as any).sendChat(ctx, 'c-other');

      expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('topilmadi'), expect.any(Object));
      expect(messagesService.getMessages).not.toHaveBeenCalled();
    });
  });

  describe('who is writing: student, parent or teacher (staff see who wrote)', () => {
    const ID = 4040;
    const person = (extra: Record<string, unknown> = {}) =>
      ({ id: 'stu', telegramId: String(ID), role: UserRole.STUDENT, isActive: true, ...extra }) as any;
    const flow = () => schoolBot.student as any;
    /** Each profile update returns the person with everything saved so far. */
    const remember = (start: Record<string, unknown> = {}) => {
      let saved = { ...start };
      usersService.getOrCreateStudent.mockImplementation(async () => person(saved));
      usersService.updateStudentProfile.mockImplementation(async (_id, data) => {
        saved = { ...saved, ...data };
        return person(saved);
      });
    };
    /** Telegram profile without a usable name (only an emoji), so the bot has to ask for it. */
    const noName = { from: { id: ID, first_name: '🌸' } };
    const tapKind = (kind: string, extra: Record<string, unknown> = noName) => flow().chooseKind(fakeCtx(ID, extra), kind);
    const answer = async (text: string) => {
      const ctx = fakeCtx(ID, noName);
      await flow().saveProfileAnswer(ctx, schoolBot.kit.session(ID), text);
      return ctx;
    };

    it('asks who is writing before a new message from someone new', async () => {
      remember();
      const ctx = fakeCtx(ID);
      await flow().sendRecipients(ctx);
      expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('Siz kimsiz?'), expect.any(Object));
      expect(schoolBot.kit.session(ID)).toMatchObject({ state: BotState.AWAITING_KIND, afterProfile: 'compose' });
    });

    it('goes straight to the recipients for a student who gave name and class before kinds existed', async () => {
      remember({ fullName: 'Aziza Karimova', className: '7-B' });
      const ctx = fakeCtx(ID);
      await flow().sendRecipients(ctx);
      expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('1/3'), expect.any(Object));
    });

    it('takes the name from the Telegram profile instead of asking (owner, 2026-12-11)', async () => {
      remember();
      await flow().sendRecipients(fakeCtx(ID, { from: { id: ID, first_name: 'Aziza 🌸', last_name: 'Karimova' } }));
      await tapKind(PersonKind.STUDENT, { from: { id: ID, first_name: 'Aziza 🌸', last_name: 'Karimova' } });
      expect(usersService.updateStudentProfile).toHaveBeenCalledWith(String(ID), { fullName: 'Aziza Karimova' });
      expect(schoolBot.kit.session(ID).state).toBe(BotState.AWAITING_CLASS);
    });

    it('a teacher with a Telegram name answers nothing after "Siz kimsiz?"', async () => {
      remember();
      await flow().sendRecipients(fakeCtx(ID));
      const ctx = fakeCtx(ID);
      await flow().chooseKind(ctx, PersonKind.TEACHER);
      expect(usersService.updateStudentProfile).toHaveBeenCalledWith(String(ID), { fullName: 'Test' });
      expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('1/3 · Kimga yozasiz?'), expect.any(Object));
    });

    it('student without a usable Telegram name: kind, name (escaped), normalised class, then the recipients', async () => {
      remember();
      await flow().sendRecipients(fakeCtx(ID, noName));
      await tapKind(PersonKind.STUDENT);
      expect(schoolBot.kit.session(ID).state).toBe(BotState.AWAITING_NAME);

      const ctx = await answer('  Ali   <Vali> ');
      expect(usersService.updateStudentProfile).toHaveBeenCalledWith(String(ID), { fullName: 'Ali <Vali>' });
      expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('Ali &lt;Vali&gt;'), expect.any(Object));
      expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('2/2 · Sinfingiz'), expect.any(Object));

      const ctx2 = await answer('7b');
      expect(usersService.updateStudentProfile).toHaveBeenLastCalledWith(String(ID), { className: '7-B' });
      expect(ctx2.reply).toHaveBeenCalledWith(expect.stringContaining('1/3'), expect.any(Object));
    });

    it('parent: own name, child name, child class, then the recipients', async () => {
      remember();
      await flow().sendRecipients(fakeCtx(ID, noName));
      await tapKind(PersonKind.PARENT);
      expect(usersService.updateStudentProfile).toHaveBeenCalledWith(String(ID), { kind: PersonKind.PARENT });

      const ctx = await answer('Dilnoza Karimova');
      expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('2/3 · Farzandingiz'), expect.any(Object));
      const ctx2 = await answer('Aziza Karimova');
      expect(usersService.updateStudentProfile).toHaveBeenLastCalledWith(String(ID), { childName: 'Aziza Karimova' });
      expect(ctx2.reply).toHaveBeenCalledWith(expect.stringContaining('3/3 · Farzandingizning sinfi'), expect.any(Object));
      const ctx3 = await answer('9 a');
      expect(usersService.updateStudentProfile).toHaveBeenLastCalledWith(String(ID), { className: '9-A' });
      expect(ctx3.reply).toHaveBeenCalledWith(expect.stringContaining('1/3'), expect.any(Object));
    });

    it('teacher: only the name, and any class or child is dropped', async () => {
      remember();
      await flow().sendRecipients(fakeCtx(ID, noName));
      await tapKind(PersonKind.TEACHER);
      expect(usersService.updateStudentProfile).toHaveBeenCalledWith(String(ID), {
        kind: PersonKind.TEACHER, childName: null, className: null,
      });
      const ctx = await answer('Nodira Usmonova');
      expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('1/3'), expect.any(Object));
    });

    it('asks again when the class is not a class', async () => {
      remember({ kind: PersonKind.STUDENT, fullName: 'Aziza Karimova' });
      schoolBot.kit.patch(ID, { state: BotState.AWAITING_CLASS, afterProfile: 'compose' });
      const ctx = await answer('bilmayman');
      expect(usersService.updateStudentProfile).not.toHaveBeenCalled();
      expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('7-B'), expect.any(Object));
      expect(schoolBot.kit.session(ID).state).toBe(BotState.AWAITING_CLASS);
    });

    it('a member of the teachers group skips "Siz kimsiz?" and is asked only the name', async () => {
      remember();
      teachers.isTeacher.mockResolvedValue(true);
      const ctx = fakeCtx(ID, noName);
      await flow().sendRecipients(ctx);
      expect(usersService.updateStudentProfile).toHaveBeenCalledWith(String(ID), {
        kind: PersonKind.TEACHER, childName: null, className: null,
      });
      expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('Ismingiz'), expect.any(Object));
      expect(schoolBot.kit.session(ID).state).toBe(BotState.AWAITING_NAME);
    });

    it('does not override a kind the person already chose', async () => {
      remember({ kind: PersonKind.PARENT, fullName: 'D K', childName: 'A K', className: '7-B' });
      teachers.isTeacher.mockResolvedValue(true);
      await flow().sendRecipients(fakeCtx(ID));
      expect(teachers.isTeacher).not.toHaveBeenCalled();
      expect(usersService.updateStudentProfile).not.toHaveBeenCalled();
    });

    it('editing starts from "Siz kimsiz?" and re-asks every question', async () => {
      remember({ kind: PersonKind.STUDENT, fullName: 'Aziza Karimova', className: '7-B' });
      await flow().editProfile(fakeCtx(ID, noName));
      expect(schoolBot.kit.session(ID).state).toBe(BotState.AWAITING_KIND);
      await tapKind(PersonKind.STUDENT);
      expect(schoolBot.kit.session(ID).state).toBe(BotState.AWAITING_NAME);
    });

    it('returns to the reply the person started after the questions', async () => {
      remember({ kind: PersonKind.STUDENT, fullName: 'Aziza Karimova' });
      conversationsService.findOne.mockResolvedValue({
        id: 'c1', caseId: '#C10001', studentId: 'stu', recipientRoleId: 'psychologist',
        category: ConversationCategory.PERSONAL, status: ConversationStatus.ANSWERED,
      } as any);

      await flow().startFollowup(fakeCtx(ID), 'c1');
      expect(schoolBot.kit.session(ID)).toMatchObject({ state: BotState.AWAITING_CLASS, afterProfile: 'reply:c1' });

      await answer('9 A');
      expect(schoolBot.kit.session(ID)).toMatchObject({ state: BotState.AWAITING_FOLLOWUP_MESSAGE, activeConversationId: 'c1' });
    });
  });

  describe('staff writing as a parent (owner, 2026-12-11)', () => {
    const ID = 777;
    const staffUser = { id: 'staff-1', telegramId: String(ID), role: UserRole.STAFF, isActive: true, staffRoleId: 'psychologist' };
    const staffCtx = (extra: Record<string, unknown> = {}) => fakeCtx(ID, { staffUser, ...extra });
    const mode = async (extra: Record<string, unknown>) => {
      const next = jest.fn();
      await schoolBot.chooseMode(staffCtx(extra), next);
      expect(next).toHaveBeenCalled();
      return Boolean(schoolBot.kit.session(ID).asParent);
    };
    let saved: Record<string, unknown>;
    beforeEach(() => {
      saved = { displayName: 'Psixolog' };
      usersService.getOrCreateStudent.mockImplementation(async () => ({ ...staffUser, ...saved }) as any);
      usersService.updateStudentProfile.mockImplementation(async (_id, data) => {
        saved = { ...saved, ...data };
        return { ...staffUser, ...saved } as any;
      });
      usersService.listRoles.mockResolvedValue([
        { id: 'principal', name: 'Direktor' }, { id: 'psychologist', name: 'Psixolog' },
      ] as any);
    });

    it('switches on with the button or a student button, and off with "Xodim paneliga" or /start', async () => {
      expect(await mode({ message: { text: 'salom' } })).toBe(false);
      expect(await mode({ message: { text: BTN.asParent } })).toBe(true);
      expect(await mode({ message: { text: 'salom' } })).toBe(true);
      expect(await mode({ message: { text: BTN.toStaff } })).toBe(false);
      expect(await mode({ callbackQuery: { data: 'student:reply:c1' } })).toBe(true);
      expect(await mode({ message: { text: '/start' } })).toBe(false);
    });

    it('never switches students or parents who are not staff', async () => {
      const next = jest.fn();
      await schoolBot.chooseMode(fakeCtx(ID, { message: { text: BTN.asParent } }), next);
      expect(next).toHaveBeenCalled();
      expect(schoolBot.kit.session(ID).asParent).toBeUndefined();
    });

    it('keeps the mode across steps and shows the way back on the menu', async () => {
      schoolBot.kit.setParentMode(ID, true);
      schoolBot.kit.reset(ID);
      expect(schoolBot.kit.session(ID).asParent).toBe(true);
      const welcome = staffCtx({ message: { text: BTN.asParent } });
      await (schoolBot.student as any).kit.render(welcome, 'x', (schoolBot.student as any).menu(welcome));
      expect(JSON.stringify(welcome.reply.mock.calls[0][1].reply_markup)).toContain(BTN.toStaff);
      const plain = fakeCtx(ID);
      expect(JSON.stringify((schoolBot.student as any).menu(plain))).not.toContain(BTN.toStaff);
    });

    it('skips "Siz kimsiz?": a staff member is a parent; the name comes from Telegram, then child and class', async () => {
      schoolBot.kit.setParentMode(ID, true);
      const ctx = staffCtx();
      await (schoolBot.student as any).sendRecipients(ctx);
      expect(usersService.updateStudentProfile).toHaveBeenCalledWith(String(ID), {
        kind: PersonKind.PARENT, childName: null, className: null,
      });
      expect(teachers.isTeacher).not.toHaveBeenCalled();
      expect(usersService.updateStudentProfile).toHaveBeenCalledWith(String(ID), { fullName: 'Test' });
      expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('1/2 · Farzandingiz'), expect.any(Object));
    });

    it('hides their own role from "Kimga yozasiz?" and refuses it if tapped', async () => {
      schoolBot.kit.setParentMode(ID, true);
      saved = { ...saved, kind: PersonKind.PARENT, fullName: 'D K', childName: 'A K', className: '7-B' };
      const ctx = staffCtx();
      await (schoolBot.student as any).sendRecipients(ctx);
      const keyboard = JSON.stringify(ctx.reply.mock.calls[0][1].reply_markup);
      expect(keyboard).toContain('recipient:principal');
      expect(keyboard).not.toContain('recipient:psychologist');

      const tap = staffCtx({ callbackQuery: { data: 'recipient:psychologist' }, answerCallbackQuery: jest.fn().mockResolvedValue(true) });
      await (schoolBot.student as any).chooseRecipient(tap, 'psychologist');
      expect(tap.answerCallbackQuery).toHaveBeenCalledWith(expect.objectContaining({ show_alert: true }));
      expect(schoolBot.kit.session(ID).recipientRoleId).toBeUndefined();
    });

    it('changing their details refreshes the Telegram name and starts from the child, never "Siz kimsiz?"', async () => {
      schoolBot.kit.setParentMode(ID, true);
      saved = { ...saved, kind: PersonKind.PARENT, fullName: 'D K', childName: 'A K', className: '7-B' };
      const ctx = staffCtx();
      await (schoolBot.student as any).editProfile(ctx);
      expect(usersService.updateStudentProfile).toHaveBeenCalledWith(String(ID), { fullName: 'Test' });
      expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('Farzandingiz'), expect.any(Object));
      expect(schoolBot.kit.session(ID).state).toBe(BotState.AWAITING_CHILD_NAME);
    });
  });

  describe('flood guard', () => {
    it('allows five new cases per person in half an hour, then asks them to wait', () => {
      const limit = (schoolBot.student as any).newCases;
      for (let i = 0; i < 5; i++) expect(limit.take(5151)).toBe(true);
      expect(limit.take(5151)).toBe(false);
      expect(limit.take(5152)).toBe(true); // per person
    });
  });

  describe('staff flow', () => {
    it('"Panelni ochish" offers the panel in Telegram and a one-time browser link, no password', async () => {
      const staffUser = { id: 'staff-1', telegramId: '777', role: UserRole.STAFF, isActive: true, staffRoleId: 'psychologist' };
      (panel as any).url = 'https://dash.example/tg';
      (panel as any).loginLink = jest.fn().mockReturnValue('https://dash.example/kirish#code123');
      const ctx = fakeCtx(777, { staffUser });
      await (schoolBot.staff as any).sendPanel(ctx);
      expect((panel as any).loginLink).toHaveBeenCalledWith('staff-1');
      const markup = JSON.stringify(ctx.reply.mock.calls[0][1].reply_markup);
      expect(markup).toContain('"web_app":{"url":"https://dash.example/tg"}');
      expect(markup).toContain('https://dash.example/kirish#code123');
    });

    it('shows a parent with their child, and signs their messages "Ota-ona"', async () => {
      const staffUser = { id: 'staff-1', telegramId: '777', role: UserRole.STAFF, isActive: true, staffRoleId: 'psychologist' };
      conversationsService.findOne.mockResolvedValue({
        id: 'c2', caseId: '#C20002', recipientRoleId: 'psychologist', category: ConversationCategory.ACADEMIC,
        status: ConversationStatus.UNANSWERED,
        student: { kind: PersonKind.PARENT, fullName: 'Dilnoza <K>', childName: 'Aziza Karimova', className: '7-B' },
      } as any);
      messagesService.getMessages.mockResolvedValue({
        data: [{ senderType: SenderType.STUDENT, content: 'Salom', createdAt: new Date() }],
        meta: { page: 1, totalPages: 1 },
      } as any);
      const ctx = fakeCtx(777, { staffUser });
      await (schoolBot.staff as any).sendCase(ctx, 'c2');
      const text = ctx.reply.mock.calls[0][0] as string;
      expect(text).toContain('Dilnoza &lt;K&gt; · ota-ona (Aziza Karimova, 7-B)');
      expect(text).toContain('Ota-ona</b> ·');
    });

    it('saves the reply as the staff user and offers the next case', async () => {
      const staffUser = { id: 'staff-1', telegramId: '777', role: UserRole.STAFF, isActive: true };
      messagesService.addMessage.mockResolvedValue({
        id: 'm1',
        conversationId: 'conv-123',
        senderId: staffUser.id,
        senderType: SenderType.STAFF,
        content: 'Yordam beramiz.',
        createdAt: new Date(),
        readAt: null,
      });
      const ctx = fakeCtx(777, { staffUser });

      await schoolBot.staff.sendReply(
        ctx,
        { state: BotState.AWAITING_REPLY, activeConversationId: 'conv-123', activeCaseId: '#A81F42' },
        'Yordam beramiz.',
      );

      expect(messagesService.addMessage).toHaveBeenCalledWith('conv-123', { content: 'Yordam beramiz.' }, staffUser, undefined);
      expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('Javob yuborildi'), expect.any(Object));
    });
  });

  describe('notifications', () => {
    it('puts the staff reply itself into the student notification, escaped and signed with the role', () => {
      const { text, keyboard } = SchoolBot.studentNotice({
        telegramId: '1',
        conversationId: 'conv-1',
        caseId: '#A81F42',
        category: ConversationCategory.ACADEMIC,
        roleId: 'psychologist',
        roleName: 'Psixolog',
        replies: ['Ertaga 10:00 da <kabinetga> keling.'],
      });
      expect(text).toContain('Psixolog javob berdi');
      expect(text).toContain('Ertaga 10:00 da &lt;kabinetga&gt; keling.');
      const data = keyboard.inline_keyboard.flat().map((b) => ('callback_data' in b ? b.callback_data : ''));
      expect(data).toEqual(['student:reply:conv-1', 'student:case:conv-1']);
    });

    it('stays under Telegram’s message limit for long replies', () => {
      const { text } = SchoolBot.studentNotice({
        telegramId: '1', conversationId: 'c', caseId: '#X', category: 'GENERAL', roleId: 'principal', roleName: 'Direktor',
        replies: ['a'.repeat(4000), 'b'.repeat(4000)],
      });
      expect(text.length).toBeLessThan(4096);
    });

    it('keeps staff notifications free of student text', () => {
      const { text } = SchoolBot.staffNotice({ telegramId: '1', conversationId: 'c', caseId: '#A81F42', category: 'URGENT', isNew: true });
      expect(text).toContain('Yangi murojaat');
      expect(text).toContain('#A81F42');
    });
  });
});
