import { PersonKind } from '@psychology/types';

/**
 * What a person types when the bot asks for their name and class.
 * Both return the cleaned value, or null when the bot should ask again.
 */

/** "  aziza   karimova " → "aziza karimova". 3–60 characters with at least one letter. */
export function parseFullName(raw: string): string | null {
  const name = raw.trim().replace(/\s+/g, ' ');
  if (name.length < 3 || name.length > 60) return null;
  return /\p{L}/u.test(name) ? name : null;
}

/**
 * The name on the person's Telegram profile, cleaned ("Aziza 🌸 Karimova" → "Aziza Karimova"), or null when it
 * is not a usable name. The bot uses it instead of asking (owner, 2026-12-11). Username and phone are never read.
 */
export function telegramName(from?: { first_name?: string; last_name?: string }): string | null {
  const raw = [from?.first_name, from?.last_name].filter(Boolean).join(' ');
  return parseFullName(raw.replace(/[^\p{L}\p{M}\s'’‘ʻ.-]/gu, ' '));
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

// ─── Who is writing: student, parent or teacher (owner, 2026-12-11) ──────────

export type ProfileStep = 'NAME' | 'CHILD_NAME' | 'CLASS';

export interface PersonProfile {
  kind?: PersonKind | null;
  fullName?: string | null;
  childName?: string | null;
  className?: string | null;
}

/** People who gave a class before kinds existed were students. */
export const kindOf = (p: PersonProfile): PersonKind | null =>
  p.kind ?? (p.className ? PersonKind.STUDENT : null);

/** The questions each kind answers, in order. */
export const profileSteps = (kind: PersonKind): ProfileStep[] =>
  kind === PersonKind.PARENT ? ['NAME', 'CHILD_NAME', 'CLASS'] : kind === PersonKind.TEACHER ? ['NAME'] : ['NAME', 'CLASS'];

const hasAnswer = (p: PersonProfile, step: ProfileStep) =>
  Boolean(step === 'NAME' ? p.fullName : step === 'CHILD_NAME' ? p.childName : p.className);

/** The questions the bot asks this person: the name only when their Telegram profile has no usable one. */
export const questions = (kind: PersonKind, from?: { first_name?: string; last_name?: string }): ProfileStep[] =>
  profileSteps(kind).filter((step) => step !== 'NAME' || !telegramName(from));

/** What the bot still has to ask: 'KIND', a step, or null when staff already know who this is. */
export function missingStep(p: PersonProfile): 'KIND' | ProfileStep | null {
  const kind = kindOf(p);
  if (!kind) return 'KIND';
  return profileSteps(kind).find((step) => !hasAnswer(p, step)) ?? null;
}

/** The step after `step` for this kind, or null when it was the last one. */
export function stepAfter(kind: PersonKind, step: ProfileStep): ProfileStep | null {
  const steps = profileSteps(kind);
  return steps[steps.indexOf(step) + 1] ?? null;
}

/**
 * How staff see the person, plain text (escape before HTML):
 * "Aziza Karimova, 7-B" · "Dilnoza Karimova · ota-ona (Aziza Karimova, 7-B)" · "Nodira Usmonova · o‘qituvchi".
 */
export function describePerson(p: PersonProfile): string | null {
  if (!p.fullName) return null;
  const kind = kindOf(p);
  if (kind === PersonKind.TEACHER) return `${p.fullName} · o‘qituvchi`;
  if (kind === PersonKind.PARENT) {
    const child = [p.childName, p.className].filter(Boolean).join(', ');
    return child ? `${p.fullName} · ota-ona (${child})` : `${p.fullName} · ota-ona`;
  }
  return p.className ? `${p.fullName}, ${p.className}` : p.fullName;
}
