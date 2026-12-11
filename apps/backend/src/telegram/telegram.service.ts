import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '../auth/auth.service';
import { Bot, BotError, Context, GrammyError, HttpError, InlineKeyboard, webhookCallback } from 'grammy';
import { autoRetry } from '@grammyjs/auto-retry';
import { Request, Response } from 'express';
import { UserRole } from '@psychology/types';
import { ConversationsService } from '../conversations/conversations.service';
import { MessagesService } from '../messages/messages.service';
import { UsersService } from '../users/users.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SchoolBot } from './bot/school.bot';
import { PanelButton } from './bot/panel-button';
import { TeacherGroup } from './bot/teacher-group';

type WebhookHandler = (request: Request, response: Response) => unknown;

const IGNORED_400 = ['query is too old', 'message is not modified', 'message to edit not found'];
/** Webhook paths that reach the bot. `student` is the pre-unification path of the same token. */
export const BOT_WEBHOOK_PATHS = ['bot', 'student'];

@Injectable()
export class TelegramService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramService.name);
  private bot?: Bot<Context>;
  private webhook?: WebhookHandler;
  private webhookMode = false;

  constructor(
    private readonly config: ConfigService,
    private readonly conversationsService: ConversationsService,
    private readonly messagesService: MessagesService,
    private readonly usersService: UsersService,
    private readonly notificationsService: NotificationsService,
    private readonly authService: AuthService,
  ) {}

  /** One token for everyone. Falls back to the old student-bot variable so existing envs keep working. */
  private token() {
    return (this.config.get<string>('BOT_TOKEN') || this.config.get<string>('STUDENT_BOT_TOKEN'))?.trim();
  }

  async onModuleInit() {
    const webhookUrl = this.config.get<string>('TELEGRAM_WEBHOOK_URL');
    const secret = this.config.get<string>('TELEGRAM_WEBHOOK_SECRET');
    this.webhookMode = (this.config.get<string>('TELEGRAM_MODE') || 'polling').toLowerCase() === 'webhook';
    if (this.webhookMode && (!webhookUrl || !secret)) {
      throw new Error('Webhook mode requires TELEGRAM_WEBHOOK_URL and TELEGRAM_WEBHOOK_SECRET.');
    }
    if (this.config.get<string>('STAFF_BOT_TOKEN')) {
      this.logger.warn('STAFF_BOT_TOKEN is no longer used: staff and students share one bot (BOT_TOKEN).');
    }

    await this.syncAdmins();
    await this.startBot();
    if (this.bot) this.registerNotifiers();
    else this.logger.warn('Notification delivery disabled: BOT_TOKEN is not configured.');
  }

  /** Only explicitly configured admin IDs; no built-in fallback identity. */
  private async syncAdmins() {
    const adminIds = (this.config.get<string>('ADMIN_TELEGRAM_IDS') ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter((id) => /^\d+$/.test(id));
    await Promise.all(
      adminIds.map((id, i) =>
        this.usersService
          .ensureStaffUser(id, UserRole.ADMIN)
          .catch(() => this.logger.warn(`Could not synchronize configured Telegram admin identity ${i + 1}.`)),
      ),
    );
    const demoted = await this.usersService.demoteAdminsExcept(adminIds).catch(() => 0);
    if (demoted) this.logger.log(`${demoted} admin(s) no longer in ADMIN_TELEGRAM_IDS are now staff.`);
  }

  private registerNotifiers() {
    const send = async (chatId: string, text: string, keyboard: InlineKeyboard) => {
      try {
        await this.bot!.api.sendMessage(chatId, text, { parse_mode: 'HTML', reply_markup: keyboard });
      } catch (err) {
        // A user who blocked the bot can never receive it: drop instead of retrying.
        if (err instanceof GrammyError && err.error_code === 403) return;
        throw err;
      }
    };

    this.notificationsService.registerStaffNotifier((notice) => {
      const { text, keyboard } = SchoolBot.staffNotice(notice);
      return send(notice.telegramId, text, keyboard);
    });
    this.notificationsService.registerStudentNotifier((notice) => {
      const { text, keyboard } = SchoolBot.studentNotice(notice);
      return send(notice.telegramId, text, keyboard);
    });
  }

  private async startBot() {
    const token = this.token();
    if (!token) {
      this.logger.warn('BOT_TOKEN is not configured; the bot is dormant.');
      return;
    }

    try {
      const bot = new Bot<Context>(token);
      // Transparently waits out Telegram 429 / 5xx instead of dropping the update.
      bot.api.config.use(autoRetry({ maxRetryAttempts: 3, maxDelaySeconds: 10 }));
      bot.catch((err) => this.handleBotError(err));
      const panel = new PanelButton(bot.api, this.config.get<string>('DASHBOARD_URL'), (userId) => this.authService.issueLoginLink(userId));
      const teachers = new TeacherGroup(bot.api, this.config.get<string>('TEACHERS_CHAT_ID'), this.usersService);
      new SchoolBot(bot, this.conversationsService, this.messagesService, this.usersService, panel, teachers);
      this.bot = bot;
      void this.setCommands(bot);
      void this.syncPanelButtons(panel);
      void teachers.syncAdmins();

      if (this.webhookMode) {
        const secret = this.config.get<string>('TELEGRAM_WEBHOOK_SECRET')!;
        // 'return' answers Telegram on slow handlers so it never re-sends the same update.
        this.webhook = webhookCallback(bot, 'express', { secretToken: secret, onTimeout: 'return', timeoutMilliseconds: 9000 });
        const url = `${this.config.get<string>('TELEGRAM_WEBHOOK_URL')!.replace(/\/$/, '')}/api/telegram/bot`;
        await bot.api.setWebhook(url, { secret_token: secret, allowed_updates: ['message', 'callback_query'] });
        this.logger.log(`bot webhook registered at ${url}`);
      } else {
        void bot
          .start({
            allowed_updates: ['message', 'callback_query'],
            onStart: (info) => this.logger.log(`bot polling as @${info.username}`),
          })
          .catch((err) => this.logger.error(`bot polling failed: ${err.message}`));
      }
    } catch (error) {
      this.logger.error(`Error initializing bot: ${error instanceof Error ? error.message : error}`);
    }
  }

  /** The "/" menu in Telegram. Best effort: the bot works without it. */
  private async setCommands(bot: Bot<Context>) {
    await bot.api
      .setMyCommands([
        { command: 'start', description: 'Bosh menyu' },
        { command: 'help', description: 'Bot qanday ishlaydi' },
        { command: 'id', description: 'Telegram ID raqamim (xodimlar uchun)' },
      ])
      .catch(() => {});
  }

  /** Active staff get the Panel menu button, disabled staff lose it. Runs once per start; /start re-applies it. */
  private async syncPanelButtons(panel: PanelButton) {
    const chats = await this.usersService.listStaffChats().catch(() => []);
    for (const { telegramId, isActive } of chats) {
      if (!telegramId) continue;
      await (isActive ? panel.show(telegramId) : panel.hide(telegramId));
    }
  }

  handleWebhook(path: string, request: Request, response: Response) {
    if (this.webhook && BOT_WEBHOOK_PATHS.includes(path)) return this.webhook(request, response);
    // Retired paths (e.g. the old staff bot) and dormant/polling mode: acknowledge so Telegram stops retrying.
    return response.status(200).json({ ok: true, status: 'dormant_or_polling' });
  }

  private handleBotError(err: BotError<Context>) {
    const e = err.error;
    if (e instanceof GrammyError) {
      if (e.error_code === 403) return this.logger.warn('bot: user blocked the bot.');
      if (e.error_code === 400 && IGNORED_400.some((d) => e.description.includes(d))) return;
      return this.logger.error(`bot Telegram API error (${e.error_code}): ${e.description}`);
    }
    if (e instanceof HttpError) return this.logger.warn(`bot network error: ${e.message}`);
    this.logger.error(`bot unexpected error: ${err.message}`, err.stack);
  }

  async onModuleDestroy() {
    if (this.webhookMode || !this.bot) return;
    await this.bot.stop();
  }
}
