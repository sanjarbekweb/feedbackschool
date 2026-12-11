/**
 * Every user-facing string of the Telegram bot lives here (see context/03-design-system.md → Bot UX writing).
 * Rules: plain Uzbek Latin, "Siz" form, one instruction per screen (placed last), role names instead of "xodim".
 * No emojis or stickers anywhere (owner, 2026-12-11): plain words and bold only.
 * All dynamic user text passed into these helpers must already be HTML-escaped.
 */
import { ConversationCategory, ConversationStatus, PersonKind } from '@psychology/types';

/** Display order of recipients in the "Kimga yozasiz?" list. */
export const ROLE_ORDER = ['principal', 'psychologist', 'counselor', 'mmibdo', 'otibdo'];

export const roleLabel = (roleId: string, name?: string) => name ?? roleId;

export const CATEGORY: Record<string, string> = {
  [ConversationCategory.GENERAL]: 'Umumiy savol',
  [ConversationCategory.ACADEMIC]: 'O‘qish va darslar',
  [ConversationCategory.PERSONAL]: 'Shaxsiy masala',
  [ConversationCategory.SOCIAL]: 'Do‘stlar va munosabatlar',
  [ConversationCategory.URGENT]: 'Shoshilinch yordam',
};
export const category = (key: string) => CATEGORY[key] ?? key;

type Status = { short: string; text: string };
/** Status as the STUDENT reads it. `short` fits on a button. */
const STUDENT_STATUS: Record<string, Status> = {
  [ConversationStatus.UNANSWERED]: { short: 'kutilmoqda', text: 'Javob kutilmoqda' },
  [ConversationStatus.IN_PROGRESS]: { short: 'ko‘rilmoqda', text: 'Ko‘rib chiqilmoqda' },
  [ConversationStatus.ANSWERED]: { short: 'javob keldi', text: 'Javob keldi' },
  [ConversationStatus.CLOSED]: { short: 'yakunlangan', text: 'Yakunlangan' },
};
/** Status as STAFF read it. */
const STAFF_STATUS: Record<string, Status> = {
  [ConversationStatus.UNANSWERED]: { short: 'kutmoqda', text: 'Javobingizni kutmoqda' },
  [ConversationStatus.IN_PROGRESS]: { short: 'ko‘rilmoqda', text: 'Ko‘rib chiqilmoqda' },
  [ConversationStatus.ANSWERED]: { short: 'javob berilgan', text: 'Javob berilgan' },
  [ConversationStatus.CLOSED]: { short: 'yopilgan', text: 'Yopilgan' },
};
export const studentStatus = (s: string): Status => STUDENT_STATUS[s] ?? { short: s, text: s };
export const staffStatus = (s: string): Status => STAFF_STATUS[s] ?? { short: s, text: s };

export const ago = (date: Date | string) => {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 60000));
  if (minutes < 1) return 'hozirgina';
  if (minutes < 60) return `${minutes} daqiqa oldin`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} soat oldin`;
  return `${Math.floor(minutes / 1440)} kun oldin`;
};

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentyabr', 'oktabr', 'noyabr', 'dekabr'];
const parts = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Tashkent', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
});
/** "3-dekabr, 14:05" (Tashkent time). ICU's Uzbek month data is unreliable, so names are spelled out. */
export const when = (value: Date | string) => {
  const p = Object.fromEntries(parts.formatToParts(new Date(value)).map((x) => [x.type, x.value]));
  return `${Number(p.day)}-${MONTHS[Number(p.month) - 1]}, ${p.hour === '24' ? '00' : p.hour}:${p.minute}`;
};

/** Shortens a quoted message to one readable preview. */
export const preview = (text: string, max = 180) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

// ─── Buttons ──────────────────────────────────────────────────────────────────

export const BTN = {
  // Student reply keyboard
  write: 'Yangi xabar',
  myMessages: 'Xabarlarim',
  help: 'Yordam',
  // Staff reply keyboard
  waiting: 'Javob kutayotganlar',
  all: 'Barcha murojaatlar',
  answered: 'Javob berilganlar',
  /** Staff: write about their own child, as a parent (owner, 2026-12-11). */
  asParent: 'Ota-ona sifatida yozish',
  toStaff: 'Xodim paneliga qaytish',
  // Inline
  cancel: 'Bekor qilish',
  back: 'Orqaga',
  home: 'Bosh menyu',
  reply: 'Javob yozish',
  writeMore: 'Yana yozish',
  fullChat: 'Butun suhbat',
  open: 'Ochish',
  markAnswered: 'Javob berildi',
  close: 'Yopish',
  older: 'Avvalgi xabarlar',
  newer: 'Keyingi xabarlar',
  nextCase: 'Keyingi murojaat',
  toList: 'Ro‘yxatga',
  toMyMessages: 'Xabarlarimga',
  // Staff menu button (opens the web dashboard inside Telegram)
  panel: 'Panel',
  /** Staff keyboard: opens the panel with no email or password (owner, 2026-12-11). */
  openPanel: 'Panelni ochish',
  panelInTelegram: 'Telegramda ochish',
  panelInBrowser: 'Brauzerda ochish (kompyuter)',
  editProfile: 'Ma’lumotlarimni o‘zgartirish',
  kind: {
    [PersonKind.STUDENT]: 'O‘quvchiman',
    [PersonKind.PARENT]: 'Ota-onaman',
    [PersonKind.TEACHER]: 'O‘qituvchiman',
  } as Record<PersonKind, string>,
};

type ReplyButton = 'write' | 'myMessages' | 'help' | 'waiting' | 'all' | 'answered' | 'asParent' | 'toStaff' | 'cancel';
/** Reply-keyboard labels from earlier bot versions (with emojis), still on some people's screens until /start. */
const LEGACY_BTN: Partial<Record<ReplyButton, string[]>> = {
  write: ['✍️ Yangi xabar', '📝 Xabar yozish'],
  myMessages: ['📬 Xabarlarim', '📨 Mening xabarlarim'],
  help: ['ℹ️ Yordam'],
  waiting: ['⏳ Javob kutayotganlar', '⏳ Javob kutilmoqda'],
  all: ['📥 Barcha murojaatlar'],
  answered: ['✅ Javob berilganlar'],
  asParent: ['👨‍👩‍👧 Ota-ona sifatida yozish'],
  toStaff: ['⬅️ Xodim paneliga'],
  cancel: ['✖️ Bekor qilish', '❌ Bekor qilish'],
};
/** Every label a reply-keyboard button may arrive with: today's and older ones. */
export const labels = (key: ReplyButton): string[] => [BTN[key], ...(LEGACY_BTN[key] ?? [])];

// ─── Student screens ──────────────────────────────────────────────────────────

export const S = {
  welcome:
    'Assalomu alaykum!\n\n' +
    'Bu maktabimizning <b>yordam boti</b>. O‘quvchilar, ota-onalar va o‘qituvchilar bu yerda direktor, psixolog va boshqa mas’ul xodimlarga yozadi.\n\n' +
    `Yozish uchun <b>${BTN.write}</b> tugmasini bosing.`,

  help: (me: string) =>
    '<b>Bot qanday ishlaydi</b>\n\n' +
    `1. <b>${BTN.write}</b>: kimga yozishni va mavzuni tanlaysiz, keyin xabaringizni yozasiz.\n` +
    '2. Javob kelganda bot uni darhol shu yerga yuboradi.\n' +
    `3. <b>${BTN.myMessages}</b>: barcha yozishmalaringiz.\n\n` +
    `Xodim sizni shunday ko‘radi: <b>${me}</b>\n` +
    'Ismingiz Telegram profilingizdan olinadi.\n' +
    'Xabaringizni faqat siz tanlagan xodim o‘qiydi.\n\n' +
    'Hayotingiz xavf ostida bo‘lsa, darhol <b>112</b> ga qo‘ng‘iroq qiling yoki yaqin kattalarga ayting.',

  /** A staff member opened "Ota-ona sifatida yozish". */
  parentWelcome:
    '<b>Ota-ona sifatida yozish</b>\n\n' +
    'Bu yerda farzandingiz haqida maktab xodimlariga yozasiz. Ular sizni ota-ona sifatida ko‘radi.\n' +
    'Bu murojaatlar xodim panelingizda ko‘rinmaydi: ularga hamkasblaringiz javob beradi.\n\n' +
    `Yozish uchun <b>${BTN.write}</b> tugmasini bosing.`,

  idleHint: `Xabar yozish uchun <b>${BTN.write}</b> tugmasini bosing.`,

  chooseRecipient: '<b>1/3 · Kimga yozasiz?</b>\n\nXabaringizni faqat siz tanlagan xodim o‘qiydi.',
  noRecipients: 'Hozircha xabar qabul qiladigan xodim yo‘q. Birozdan keyin qayta urinib ko‘ring.',
  recipientGone: 'Bu xodim hozir xabar qabul qilmayapti. Boshqasini tanlang.',

  chooseCategory: (to: string) => `<b>2/3 · Mavzu</b>\n\nKimga: <b>${to}</b>\n\nMavzuni tanlang.`,
  pickRecipientFirst: 'Avval kimga yozishni tanlang.',

  writeMessage: (to: string, topic: string) =>
    '<b>3/3 · Xabaringizni yozing</b>\n\n' +
    `Kimga: <b>${to}</b>\nMavzu: <b>${topic}</b>\n\n` +
    'Fikringizni bitta xabarda yozib yuboring.',

  askKind: '<b>Siz kimsiz?</b>\n\nXodim kim yozganini bilishi kerak. Bu faqat bir marta so‘raladi.',
  /** `step` is "1/2 · " or "" (one question, no counter). Asked only when the Telegram name is not usable. */
  askName: (step: string, kind: PersonKind) =>
    `<b>${step}Ismingiz</b>\n\n` +
    `Ism va familiyangizni yozing, masalan: <i>${kind === PersonKind.STUDENT ? 'Aziza Karimova' : 'Dilnoza Karimova'}</i>`,
  askChildName: (step: string, name: string) =>
    `<b>${step}Farzandingiz</b>\n\n${name ? `Rahmat, ${name}. ` : ''}` +
    'Qaysi farzandingiz haqida yozasiz? Ism va familiyasini yozing, masalan: <i>Aziza Karimova</i>',
  askClass: (step: string, name: string) =>
    `<b>${step}Sinfingiz</b>\n\n${name ? `Rahmat, ${name}. ` : ''}Sinfingizni yozing, masalan: <i>7-B</i>`,
  askChildClass: (step: string, child: string) =>
    `<b>${step}Farzandingizning sinfi</b>\n\n${child} qaysi sinfda o‘qiydi? Masalan: <i>7-B</i>`,
  badName: 'Ism va familiyani to‘liq yozing, masalan: <i>Aziza Karimova</i>',
  badClass: 'Sinfni raqam va harf bilan yozing, masalan: <i>7-B</i> yoki <i>11-A</i>',
  pickKind: 'Avval kim ekaningizni tanlang.',
  profileSaved: (me: string) => `<b>Saqlandi.</b> Xodimlar sizni shunday ko‘radi: <b>${me}</b>`,
  noProfile: 'hali kiritilmagan',

  sent: (to: string) =>
    '<b>Xabaringiz yuborildi.</b>\n\n' +
    `Kimga: ${to}\n\n` +
    `Javob kelishi bilan shu yerda ko‘rasiz. Barcha yozishmalar: <b>${BTN.myMessages}</b>.`,
  followupSent: (to: string) => `<b>Yuborildi.</b> ${to} javob berishi bilan sizga xabar beramiz.`,
  sendFailed: 'Xabaringiz yuborilmadi: internet yoki serverda uzilish bo‘ldi. Iltimos, qayta yuboring.',
  /** Per-person limit against flooding the staff (review 2026-12-11). */
  slowDown: 'Siz qisqa vaqtda juda ko‘p murojaat yubordingiz. Biroz kutib, keyin yozing.',

  writeFollowup: (to: string) => `<b>${to}</b>ga yozing\n\nXabaringizni bitta xabarda yuboring.`,

  emptyList: 'Hali xabar yozmagansiz.\n\nBirinchi xabaringizni yozish uchun quyidagi tugmani bosing.',
  list: (total: number) => `<b>Xabarlarim</b> · ${total} ta\n\nKo‘rish uchun tanlang.`,

  chatHeader: (to: string, topic: string, status: Status) => `<b>${to} bilan suhbat</b>\n${topic} · ${status.text}\n`,
  you: '<b>Siz</b>',
  closed: `Bu suhbat yakunlangan. Yangi savol bo‘lsa, <b>${BTN.write}</b> tugmasini bosing.`,

  notFound: `Bu murojaat topilmadi. <b>${BTN.myMessages}</b> bo‘limidan tanlang.`,

  /** Push notification: the reply itself, signed with the role. */
  replyArrived: (from: string, replies: string[], topic: string) =>
    `<b>${from} javob berdi</b>\n\n` +
    replies.map((r) => `<blockquote>${r}</blockquote>`).join('\n') +
    `\n\n<i>Mavzu: ${topic}</i>`,
  /** Variant used when reply text is kept out of notifications. */
  replyArrivedHidden: (from: string, topic: string) =>
    `<b>${from} javob berdi</b>\n\nO‘qish uchun <b>${BTN.fullChat}</b> tugmasini bosing.\n\n<i>Mavzu: ${topic}</i>`,
};

// ─── Staff screens ────────────────────────────────────────────────────────────

export const T = {
  welcome: (name: string, role: string, waiting: number, hasPanel = false) =>
    `Assalomu alaykum, <b>${name}</b>.\nSiz <b>${role}</b> sifatida kirdingiz.\n\n` +
    (hasPanel ? `To‘liq panel: <b>${BTN.openPanel}</b> tugmasi. Parol kerak emas.\n\n` : '') +
    (waiting
      ? `<b>${waiting} ta</b> murojaat javobingizni kutmoqda. Ko‘rish uchun <b>${BTN.waiting}</b> tugmasini bosing.`
      : 'Hozir javob kutayotgan murojaat yo‘q. Yangi xabar kelsa, darhol shu yerga yuboraman.'),

  listTitle: {
    UNANSWERED: '<b>Javob kutayotganlar</b>',
    ALL: '<b>Barcha murojaatlar</b>',
    ANSWERED: '<b>Javob berilganlar</b>',
  } as Record<string, string>,
  listEmpty: {
    UNANSWERED: 'Barcha murojaatlarga javob berilgan. Rahmat!',
    ALL: 'Hozircha murojaat yo‘q.',
    ANSWERED: 'Hali javob berilgan murojaat yo‘q.',
  } as Record<string, string>,
  listRow: (caseId: string, topic: string, since: string, status: Status) =>
    `<b>${caseId}</b> · ${topic}\n<i>${since} · ${status.short}</i>`,
  listFooter: 'Ochish uchun murojaatni tanlang.',

  caseHeader: (caseId: string, student: string, topic: string, status: Status) =>
    `<b>Murojaat ${caseId}</b>\n${student}\n${topic} · ${status.text}\n`,
  /** Who wrote, as the author of a message in the case view. */
  author: {
    [PersonKind.STUDENT]: '<b>O‘quvchi</b>',
    [PersonKind.PARENT]: '<b>Ota-ona</b>',
    [PersonKind.TEACHER]: '<b>O‘qituvchi</b>',
  } as Record<PersonKind, string>,
  /** Case header line: "Aziza Karimova, 7-B" (already escaped), or a fallback before the person said who they are. */
  personLine: (_kind: PersonKind | null, who: string | null) => (who ? `<b>${who}</b>` : 'Ismi hali kiritilmagan'),
  noMessages: '<i>Xabarlar yo‘q</i>',

  writeReply: (caseId: string, last?: string) =>
    `<b>${caseId}</b> ga javob yozing\n\n` +
    (last ? `Oxirgi xabar:\n<blockquote>${last}</blockquote>\n\n` : '') +
    'Javobingiz darhol yetkaziladi. Ismingiz emas, lavozimingiz ko‘rinadi.',
  replySent: (caseId: string) => `<b>Javob yuborildi.</b>\n${caseId}: yozgan kishi uni hozir ko‘radi.`,
  replyFailed: 'Javobingiz yuborilmadi. Internetni tekshirib, qayta yuboring.',
  caseClosed: 'Bu murojaat yopilgan, javob yozib bo‘lmaydi.',
  statusSaved: { ANSWERED: 'Javob berildi deb belgilandi', CLOSED: 'Murojaat yopildi' } as Record<string, string>,
  notFound: 'Murojaat topilmadi yoki u sizning lavozimingizga yuborilmagan.',

  /** "Panelni ochish": both ways in, no password. The browser link is personal and short-lived. */
  panel: (withLink: boolean) =>
    '<b>Panel</b>\n\n' +
    `<b>${BTN.panelInTelegram}</b>: shu yerning o‘zida, darhol.` +
    (withLink
      ? `\n<b>${BTN.panelInBrowser}</b>: kompyuterda ochish uchun. Havola 5 daqiqa ishlaydi va faqat bir marta. Uni hech kimga bermang.`
      : ''),
  panelOff: 'Panel hozircha sozlanmagan. Administratorga ayting.',

  /** Push notification. Never contains the sender's text or name (lock screens in staff rooms). */
  newCase: (caseId: string, topic: string) => `<b>Yangi murojaat</b> ${caseId}\n${topic}\n\nJavobingiz kutilmoqda.`,
  followup: (caseId: string, topic: string) => `<b>Yana xabar keldi</b> ${caseId}\n${topic}`,
};

// ─── Shared ───────────────────────────────────────────────────────────────────

export const COMMON = {
  textOnly: 'Hozircha faqat matnli xabar qabul qilinadi. Iltimos, yozib yuboring.',
  tooLong: (len: number) => `Xabar juda uzun (${len} belgi). 4000 belgigacha qisqartirib, qayta yuboring.`,
  myId: (id: number) =>
    `Sizning Telegram ID raqamingiz: <code>${id}</code>\n\n` +
    'Maktab xodimi bo‘lsangiz, shu raqamni administratorga yuboring. U sizni qo‘shgach, /start ni bosing.',
  inactive: 'Hisobingiz vaqtincha o‘chirilgan. Maktab administratoriga murojaat qiling.',
};
