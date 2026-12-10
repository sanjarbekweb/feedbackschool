const TELEGRAM_SAFE_TEXT_LIMIT = 4000;

/**
 * Splits plain text on line boundaries while remaining safely below Telegram's
 * 4096-character message limit. Sensitive text is never logged or transformed.
 */
export function splitTelegramText(
  text: string,
  limit = TELEGRAM_SAFE_TEXT_LIMIT,
): string[] {
  if (text.length <= limit) return [text];

  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > limit) {
    const preferredBoundary = remaining.lastIndexOf('\n', limit);
    let boundary =
      preferredBoundary >= Math.floor(limit / 2)
        ? preferredBoundary + 1
        : limit;
    // Never cut an HTML entity such as &amp; in half.
    const amp = remaining.lastIndexOf('&', boundary - 1);
    if (amp > remaining.lastIndexOf(';', boundary - 1) && boundary - amp < 8) boundary = amp;
    chunks.push(remaining.slice(0, boundary));
    remaining = remaining.slice(boundary);
  }

  if (remaining) chunks.push(remaining);
  return chunks;
}
