import { Api } from 'grammy';
import { Logger } from '@nestjs/common';
import { BTN } from './texts';

/**
 * The "Panel" menu button that opens the web dashboard inside Telegram (Mini App).
 * Set per chat, so only staff ever see it; students keep the default menu.
 * Best effort: a failure here never blocks the bot.
 */
export class PanelButton {
  private readonly logger = new Logger(PanelButton.name);
  /** Mini App URL, or undefined when DASHBOARD_URL is missing or not HTTPS (Telegram requires HTTPS). */
  readonly url?: string;
  private readonly base?: string;

  constructor(
    private readonly api: Api,
    dashboardUrl?: string,
    private readonly issueCode?: (userId: string) => string,
  ) {
    const base = dashboardUrl?.trim().replace(/\/$/, '');
    if (base?.startsWith('https://')) {
      this.base = base;
      this.url = `${base}/tg`;
    }
    else if (base) this.logger.warn('DASHBOARD_URL must start with https:// — the Panel button is disabled.');
  }

  get isEnabled() {
    return Boolean(this.url);
  }

  /** One-time sign-in link for a browser (5 minutes, single use), or undefined when the panel is off. */
  loginLink(userId: string) {
    return this.base && this.issueCode ? `${this.base}/kirish#${this.issueCode(userId)}` : undefined;
  }

  async show(chatId: number | string) {
    if (!this.url) return;
    await this.api
      .setChatMenuButton({ chat_id: Number(chatId), menu_button: { type: 'web_app', text: BTN.panel, web_app: { url: this.url } } })
      .catch(() => this.logger.warn('Could not set the Panel button for a staff chat.'));
  }

  async hide(chatId: number | string) {
    await this.api
      .setChatMenuButton({ chat_id: Number(chatId), menu_button: { type: 'default' } })
      .catch(() => this.logger.warn('Could not reset the menu button for a chat.'));
  }
}
