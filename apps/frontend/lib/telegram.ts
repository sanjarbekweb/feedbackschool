/**
 * Minimal Telegram Mini App bridge, without loading telegram-web-app.js (~70 kB).
 * Telegram puts the signed launch data in the URL fragment (`#tgWebAppData=…`);
 * the API verifies its signature, so nothing here is trusted on its own.
 */

type TelegramWindow = Window & {
  TelegramWebviewProxy?: { postEvent: (type: string, data: string) => void };
};

/** The raw signed `initData` string, or null when the page was not opened from the bot. */
export function readTelegramInitData(): string | null {
  if (typeof window === 'undefined') return null;
  const data = new URLSearchParams(window.location.hash.slice(1)).get('tgWebAppData');
  return data || null;
}

/** Tells the Telegram app something (e.g. "ready", "expand"). Silently does nothing outside Telegram. */
export function postTelegramEvent(type: 'web_app_ready' | 'web_app_expand') {
  const w = window as TelegramWindow;
  try {
    if (w.TelegramWebviewProxy) w.TelegramWebviewProxy.postEvent(type, '{}');
    else if (w.parent !== w) w.parent.postMessage(JSON.stringify({ eventType: type, eventData: {} }), 'https://web.telegram.org');
  } catch {
    // Not inside Telegram: nothing to tell.
  }
}
