import { Bot, Context } from 'grammy';
import { ConversationCategory, ConversationStatus, SenderType, UserRole } from '@psychology/types';
import { ConversationsService } from '../conversations/conversations.service';
import { MessagesService } from '../messages/messages.service';
import { UsersService } from '../users/users.service';
import { SchoolBot } from './bot/school.bot';
import { PanelButton } from './bot/panel-button';
import { BotState } from './types/session';

describe('Unified school bot', () => {
  let schoolBot: SchoolBot;
  let conversationsService: jest.Mocked<ConversationsService>;
  let messagesService: jest.Mocked<MessagesService>;
  let usersService: jest.Mocked<UsersService>;
  let panel: jest.Mocked<PanelButton>;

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
    schoolBot = new SchoolBot(new Bot<Context>('123456:dummy-token'), conversationsService, messagesService, usersService, panel);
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

  describe('student name and class (staff see who wrote)', () => {
    const ID = 4040;
    const student = (extra: Record<string, unknown> = {}) =>
      ({ id: 'stu', telegramId: String(ID), role: UserRole.STUDENT, isActive: true, ...extra }) as any;
    const flow = () => schoolBot.student as any;

    it('asks for the name before a new message when it is not known', async () => {
      usersService.getOrCreateStudent.mockResolvedValue(student());
      const ctx = fakeCtx(ID);
      await flow().sendRecipients(ctx);
      expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('1/2 · Ismingiz'), expect.any(Object));
      expect(schoolBot.kit.session(ID)).toMatchObject({ state: BotState.AWAITING_NAME, afterProfile: 'compose' });
    });

    it('goes straight to the recipients when name and class are known', async () => {
      usersService.getOrCreateStudent.mockResolvedValue(student({ fullName: 'Aziza Karimova', className: '7-B' }));
      const ctx = fakeCtx(ID);
      await flow().sendRecipients(ctx);
      expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('1/3'), expect.any(Object));
    });

    it('saves name, then a normalised class, then continues to the recipients', async () => {
      usersService.getOrCreateStudent.mockResolvedValue(student());
      usersService.updateStudentProfile.mockImplementation(async (_id, data) => student({ fullName: 'Ali <Vali>', ...data }));
      schoolBot.kit.patch(ID, { state: BotState.AWAITING_NAME, afterProfile: 'compose' });

      const ctx = fakeCtx(ID);
      await flow().saveProfileAnswer(ctx, schoolBot.kit.session(ID), '  Ali   <Vali> ');
      expect(usersService.updateStudentProfile).toHaveBeenCalledWith(String(ID), { fullName: 'Ali <Vali>' });
      expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('Ali &lt;Vali&gt;'), expect.any(Object));
      expect(schoolBot.kit.session(ID).state).toBe(BotState.AWAITING_CLASS);

      usersService.getOrCreateStudent.mockResolvedValue(student({ fullName: 'Ali <Vali>', className: '7-B' }));
      const ctx2 = fakeCtx(ID);
      await flow().saveProfileAnswer(ctx2, schoolBot.kit.session(ID), '7b');
      expect(usersService.updateStudentProfile).toHaveBeenLastCalledWith(String(ID), { className: '7-B' });
      expect(ctx2.reply).toHaveBeenCalledWith(expect.stringContaining('1/3'), expect.any(Object));
    });

    it('asks again when the class is not a class', async () => {
      schoolBot.kit.patch(ID, { state: BotState.AWAITING_CLASS, afterProfile: 'compose' });
      const ctx = fakeCtx(ID);
      await flow().saveProfileAnswer(ctx, schoolBot.kit.session(ID), 'bilmayman');
      expect(usersService.updateStudentProfile).not.toHaveBeenCalled();
      expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('7-B'), expect.any(Object));
      expect(schoolBot.kit.session(ID).state).toBe(BotState.AWAITING_CLASS);
    });

    it('returns to the reply the student started after the questions', async () => {
      usersService.getOrCreateStudent.mockResolvedValue(student({ fullName: 'Aziza Karimova' }));
      conversationsService.findOne.mockResolvedValue({
        id: 'c1', caseId: '#C10001', studentId: 'stu', recipientRoleId: 'psychologist',
        category: ConversationCategory.PERSONAL, status: ConversationStatus.ANSWERED,
      } as any);

      const ctx = fakeCtx(ID);
      await flow().startFollowup(ctx, 'c1');
      expect(schoolBot.kit.session(ID)).toMatchObject({ state: BotState.AWAITING_CLASS, afterProfile: 'reply:c1' });

      usersService.updateStudentProfile.mockResolvedValue(student({ fullName: 'Aziza Karimova', className: '9-A' }));
      usersService.getOrCreateStudent.mockResolvedValue(student({ fullName: 'Aziza Karimova', className: '9-A' }));
      await flow().saveProfileAnswer(fakeCtx(ID), schoolBot.kit.session(ID), '9 A');
      expect(schoolBot.kit.session(ID)).toMatchObject({ state: BotState.AWAITING_FOLLOWUP_MESSAGE, activeConversationId: 'c1' });
    });
  });

  describe('staff flow', () => {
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
      expect(text).toContain('🧠 Psixolog javob berdi');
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
