import type { ComponentType } from 'react';
import { BookOpen, Brain, GraduationCap, MessageCircle, ShieldCheck, Users } from 'lucide-react';
import { ConversationListItem, PersonKind } from '@psychology/types';

type Icon = ComponentType<{ className?: string }>;
export type Tone = 'accent' | 'success' | 'warning' | 'danger' | 'neutral';

export const ROLES: { id: string; label: string; description: string; icon: Icon }[] = [
  { id: 'principal', label: 'Direktor', description: 'Direktorga yozilgan murojaatlar', icon: GraduationCap },
  { id: 'psychologist', label: 'Psixolog', description: 'Psixologga yozilgan murojaatlar', icon: Brain },
  { id: 'counselor', label: 'Maktab maslahatchi', description: 'Maslahatchiga yozilgan murojaatlar', icon: MessageCircle },
  { id: 'mmibdo', label: "MMIBDO'", description: "MMIBDO'ga yozilgan murojaatlar", icon: BookOpen },
  { id: 'otibdo', label: "O'TIBDO'", description: "O'TIBDO'ga yozilgan murojaatlar", icon: Users },
];
export const ADMIN_ROLE = { id: 'admin', label: 'Administrator', description: '', icon: ShieldCheck };

export const STATUS: Record<string, { label: string; tone: Tone }> = {
  UNANSWERED: { label: 'Kutilmoqda', tone: 'warning' },
  IN_PROGRESS: { label: 'Jarayonda', tone: 'accent' },
  ANSWERED: { label: 'Javob berilgan', tone: 'success' },
  CLOSED: { label: 'Yopilgan', tone: 'neutral' },
};

/** `color` is a theme token (globals.css --cat-*), usable in inline styles and SVG. */
export const CATEGORY: Record<string, { label: string; color: string }> = {
  URGENT: { label: 'Shoshilinch', color: 'rgb(var(--cat-urgent))' },
  ACADEMIC: { label: 'O‘qish', color: 'rgb(var(--cat-academic))' },
  SOCIAL: { label: 'Munosabatlar', color: 'rgb(var(--cat-social))' },
  PERSONAL: { label: 'Shaxsiy', color: 'rgb(var(--cat-personal))' },
  GENERAL: { label: 'Umumiy', color: 'rgb(var(--cat-general))' },
};

const TZ = 'Asia/Tashkent';
// Browsers ship incomplete Uzbek month data ("M12"), so month names are spelled out here.
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentyabr', 'oktabr', 'noyabr', 'dekabr'];
const partsFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
});
const parts = (v: string | Date) => {
  const p = Object.fromEntries(partsFmt.formatToParts(new Date(v)).map((x) => [x.type, x.value]));
  return { y: p.year, m: MONTHS[Number(p.month) - 1], d: Number(p.day), time: `${p.hour === '24' ? '00' : p.hour}:${p.minute}` };
};

export const fmt = {
  /** "3-dekabr, 14:05" */
  dateTime: (v: string | Date) => { const p = parts(v); return `${p.d}-${p.m}, ${p.time}`; },
  /** "14:05" */
  time: (v: string | Date) => parts(v).time,
  /** "14:05" today, otherwise "3-dek" — for tight list rows on phones. */
  short: (v: string | Date) => {
    const p = parts(v);
    return sameDay(v, new Date()) ? p.time : `${p.d}-${p.m.slice(0, 3)}`;
  },
  /** "3-dekabr, 2026" */
  date: (v: string | Date) => { const p = parts(v); return `${p.d}-${p.m}, ${p.y}`; },
};

type StudentLike = {
  fullName?: string | null;
  className?: string | null;
  kind?: PersonKind | null;
  childName?: string | null;
  studentIdentifier?: string | null;
} | null | undefined;

/** Who writes through the bot. Everyone who gave a class before kinds existed was a student. */
export const personKind = (c: { student?: StudentLike }): PersonKind | null =>
  c.student?.kind ?? (c.student?.className ? PersonKind.STUDENT : null);
export const KIND_LABEL: Record<PersonKind, string> = {
  [PersonKind.STUDENT]: 'O‘quvchi',
  [PersonKind.PARENT]: 'Ota-ona',
  [PersonKind.TEACHER]: 'O‘qituvchi',
};

/** The person's own name, asked by the bot. People who have not written since names were asked show a plain fallback. */
export const studentName = (c: { student?: StudentLike }) => c.student?.fullName || 'Ismi kiritilmagan';
/** A student's class ("7-B"); null for parents and teachers, or when not known yet. */
export const studentClass = (c: { student?: StudentLike }) =>
  personKind(c) === PersonKind.STUDENT ? c.student?.className || null : null;
/** What to show next to the name: "7-B" · "Ota-ona · Aziza Karimova, 7-B" · "O‘qituvchi" · null. */
export const personDetail = (c: { student?: StudentLike }) => {
  const kind = personKind(c);
  if (kind === PersonKind.STUDENT) return studentClass(c);
  if (kind === PersonKind.TEACHER) return KIND_LABEL.TEACHER;
  if (kind === PersonKind.PARENT) {
    const child = [c.student?.childName, c.student?.className].filter(Boolean).join(', ');
    return child ? `${KIND_LABEL.PARENT} · ${child}` : KIND_LABEL.PARENT;
  }
  return null;
};
/** The round badge in lists: the class for students, the first letter of the name otherwise. */
export const personBadge = (c: { student?: StudentLike }) =>
  studentClass(c) ?? (c.student?.fullName ? c.student.fullName.charAt(0).toUpperCase() : '—');
/** "Aziza Karimova · 7-B" / "Dilnoza Karimova · Ota-ona · Aziza Karimova, 7-B" for one-line places. */
export const studentLine = (c: { student?: StudentLike }) => {
  const detail = personDetail(c);
  return detail ? `${studentName(c)} · ${detail}` : studentName(c);
};

const dayKey = (v: string | Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(v));

/** "Bugun" / "Kecha" / "3-dekabr, 2026" — chat day separators. */
export const dayLabel = (v: string | Date) => {
  const key = dayKey(v);
  if (key === dayKey(new Date())) return 'Bugun';
  if (key === dayKey(new Date(Date.now() - 86_400_000))) return 'Kecha';
  return fmt.date(v);
};
export const sameDay = (a: string | Date, b: string | Date) => dayKey(a) === dayKey(b);

/** How long a student has been waiting, with a tone that escalates: < 1 h calm, < 24 h amber, longer red. */
export function waitTime(since: string | Date): { label: string; tone: Tone } {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(since).getTime()) / 60_000));
  if (minutes < 1) return { label: 'hozirgina', tone: 'neutral' };
  if (minutes < 60) return { label: `${minutes} daqiqa`, tone: 'neutral' };
  if (minutes < 1440) return { label: `${Math.floor(minutes / 60)} soat`, tone: 'warning' };
  return { label: `${Math.floor(minutes / 1440)} kun`, tone: 'danger' };
}

/** Recipient role name, e.g. "Psixolog", for any conversation. */
export const roleName = (roleId?: string | null) => ROLES.find((r) => r.id === roleId)?.label ?? 'Xodim';
