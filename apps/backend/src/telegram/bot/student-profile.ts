/**
 * What a student types when the bot asks for their name and class.
 * Both return the cleaned value, or null when the bot should ask again.
 */

/** "  aziza   karimova " → "aziza karimova". 3–60 characters with at least one letter. */
export function parseFullName(raw: string): string | null {
  const name = raw.trim().replace(/\s+/g, ' ');
  if (name.length < 3 || name.length > 60) return null;
  return /\p{L}/u.test(name) ? name : null;
}

const CLASS = /^(\d{1,2})\s*[-–—]?\s*["'«“‘]?\s*(\p{L})?\s*["'»”’]?$/u;

/** "7b", "7 - B", "11 «A»" → "7-B", "7-B", "11-A"; "7" stays "7". Grades 1–11 only. */
export function parseClassName(raw: string): string | null {
  const match = CLASS.exec(raw.trim());
  if (!match) return null;
  const grade = Number(match[1]);
  if (grade < 1 || grade > 11) return null;
  return match[2] ? `${grade}-${match[2].toUpperCase()}` : String(grade);
}
