import Link from 'next/link';
import { Lock, LogIn, MessageCircleHeart, Send, ShieldCheck, UserRound } from 'lucide-react';
import { ROLES } from '@/lib/labels';
import { buttonClass } from '@/components/ui';
import { cn } from '@/lib/utils';

/** Public page for students and parents. Static: rendered once at build time, no API calls. */

const BOT = process.env.NEXT_PUBLIC_BOT_USERNAME?.replace(/^@/, '');
const BOT_URL = BOT ? `https://t.me/${BOT}` : null;

const STEPS = [
  { title: 'Kimga yozishni tanlang', text: 'Direktor, psixolog, maslahatchi yoki direktor o‘rinbosarlari. Xabaringizni faqat siz tanlagan xodim o‘qiydi.' },
  { title: 'Mavzuni tanlab, yozing', text: 'O‘qish, munosabatlar, shaxsiy masala yoki shoshilinch yordam. O‘z so‘zlaringiz bilan, bemalol yozing.' },
  { title: 'Javobni shu yerda o‘qing', text: 'Javob kelishi bilan bot uni sizga to‘liq yuboradi. Hech narsani qidirish shart emas.' },
];

const PROMISES = [
  { icon: UserRound, title: 'Xodim kim yozganini biladi', text: 'Bot birinchi marta kimligingizni so‘raydi: o‘quvchi bo‘lsangiz ism va sinf, ota-ona bo‘lsangiz farzandingizni ham. Shunda xodim aniq yordam bera oladi.' },
  { icon: Lock, title: 'Faqat siz tanlagan odam o‘qiydi', text: 'Psixologga yozganingizni direktor ko‘rmaydi. Har bir xodim faqat o‘ziga yozilgan xabarlarni ko‘radi.' },
  { icon: ShieldCheck, title: 'Hech qayerda e’lon qilinmaydi', text: 'Xabarlar guruhlarga yuborilmaydi va tizim jurnallariga yozilmaydi.' },
];

export default function HomePage() {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex h-20 max-w-6xl items-center justify-between px-5 sm:px-8">
        <Link href="/" className="flex min-w-0 items-center gap-3 whitespace-nowrap text-[0.9375rem] font-bold sm:text-lg">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-on-accent">
            <MessageCircleHeart className="h-5 w-5" />
          </span>
          Maktab yordam xizmati
        </Link>
        <Link href="/login" className={buttonClass('ghost')}>
          <LogIn className="h-5 w-5" />
          <span className="sm:hidden">Kirish</span>
          <span className="hidden sm:inline">Xodimlar kirishi</span>
        </Link>
      </header>

      {/* Hero: the promise on the left, the real experience on the right. */}
      <section className="paper-grid border-y border-line">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-14 sm:px-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:py-20">
          <div>
            <h1 className="text-[2.75rem] font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-[4rem] lg:text-[4.75rem]">
              Aytish qiyin bo‘lsa, yozing.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-fg-2 sm:text-xl">
              O‘quvchi, ota-ona yoki o‘qituvchi bo‘lsangiz ham, direktor, psixolog va maktab xodimlariga Telegram orqali yozing. Javob o‘sha chatning o‘ziga keladi.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              {BOT_URL ? (
                <a href={BOT_URL} className={cn(buttonClass('primary', 'lg'), 'h-14 text-lg sm:h-12 sm:text-base')} target="_blank" rel="noopener noreferrer">
                  <Send className="h-5 w-5" />
                  Botda yozish
                </a>
              ) : (
                <p className="rounded-xl bg-surface px-4 py-3 text-base text-fg-2 shadow-sm">Bot havolasini sinf rahbaringizdan so‘rang.</p>
              )}
              <a href="#qanday" className={cn(buttonClass('secondary', 'lg'), 'h-14 sm:h-12')}>Qanday ishlaydi</a>
            </div>
            <p className="mt-6 flex items-center gap-2 text-base text-muted">
              <Lock className="h-4 w-4 shrink-0" />
              Xabaringizni faqat siz tanlagan xodim o‘qiydi.
            </p>
          </div>

          <PhoneDemo />
        </div>
      </section>

      <section id="qanday" className="mx-auto max-w-6xl scroll-mt-8 px-5 py-16 sm:px-8 lg:py-24">
        <h2 className="text-[2rem] font-bold leading-tight sm:text-[2.5rem]">Uch qadam, bir daqiqa</h2>
        <ol className="mt-10 grid gap-8 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="border-t-2 border-fg pt-5">
              <span className="text-[2.5rem] font-extrabold leading-none text-accent">{i + 1}</span>
              <h3 className="mt-3 text-xl font-bold">{s.title}</h3>
              <p className="mt-2 text-base leading-relaxed text-fg-2">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:py-24">
          <div>
            <h2 className="text-[2rem] font-bold leading-tight sm:text-[2.5rem]">Kimga yozish mumkin</h2>
            <p className="mt-4 max-w-md text-lg text-fg-2">Kim bilan gaplashish qulayroq bo‘lsa, o‘shani tanlang. Bilmasangiz, psixologga yozing.</p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {ROLES.map(({ id, label, icon: Icon }) => (
              <li key={id} className="flex items-center gap-4 rounded-2xl border border-line p-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-fg">
                  <Icon className="h-6 w-6" />
                </span>
                <span className="text-lg font-semibold">{label}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-24">
        <h2 className="text-[2rem] font-bold leading-tight sm:text-[2.5rem]">Ochiq, lekin ehtiyotkor</h2>
        <div className="mt-10 grid gap-8 md:grid-cols-3">
          {PROMISES.map(({ icon: Icon, title, text }) => (
            <div key={title}>
              <Icon className="h-7 w-7 text-accent" />
              <h3 className="mt-4 text-xl font-bold">{title}</h3>
              <p className="mt-2 text-base leading-relaxed text-fg-2">{text}</p>
            </div>
          ))}
        </div>
        <p className="mt-12 rounded-2xl bg-danger-soft px-5 py-4 text-base font-medium text-danger">
          Agar hayotingiz yoki sog‘lig‘ingiz xavf ostida bo‘lsa, botni kutmang: darhol 112 ga qo‘ng‘iroq qiling yoki yaqin kattalarga ayting.
        </p>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div>
            <p className="font-semibold">Maktab xodimimisiz?</p>
            <p className="text-base text-muted">
              Xuddi shu botni oching va <span className="font-semibold text-fg-2">/id</span> yozing. Raqamingizni administratorga yuboring. U sizni qo‘shgach, bot sizga xodim menyusini ko‘rsatadi.
            </p>
          </div>
          <Link href="/login" className={buttonClass('secondary')}>Veb-panelga kirish</Link>
        </div>
      </footer>
    </div>
  );
}

/** A Telegram-like chat: the student writes, the reply arrives inside the notification. Plays once on load. */
function PhoneDemo() {
  const bubble = 'animate-bubble-in max-w-[85%] rounded-2xl px-4 py-2.5 text-[0.9375rem] leading-snug shadow-sm';
  return (
    <figure aria-label="Botdagi suhbat namunasi" className="mx-auto w-full max-w-sm">
      <div className="overflow-hidden rounded-[2.25rem] border-[6px] border-fg bg-surface-2 shadow-2xl shadow-accent/15">
        <div className="flex items-center gap-3 border-b border-line bg-surface px-5 py-3.5">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-accent text-on-accent">
            <MessageCircleHeart className="h-5 w-5" />
          </span>
          <div className="leading-tight">
            <p className="text-[0.9375rem] font-semibold">Maktab yordam boti</p>
            <p className="text-sm text-muted">bot</p>
          </div>
        </div>
        <div className="flex min-h-[26rem] flex-col justify-end gap-3 p-4">
          <p className={`${bubble} ml-auto rounded-br-md bg-accent text-on-accent`} style={{ animationDelay: '200ms' }}>
            Assalomu alaykum. Imtihondan juda xavotirdaman, kechasi uxlay olmayapman.
          </p>
          <p className={`${bubble} rounded-bl-md bg-surface`} style={{ animationDelay: '900ms' }}>
            ✅ <b>Xabaringiz yuborildi!</b>
            <br />
            Kimga: 🧠 Psixolog
          </p>
          <div className={`${bubble} rounded-bl-md bg-surface`} style={{ animationDelay: '1900ms' }}>
            <p>📩 <b>🧠 Psixolog javob berdi</b></p>
            <p className="mt-2 border-l-[3px] border-accent pl-3 text-fg-2">
              Bu juda tabiiy holat, yolg‘iz emassiz. Ertaga 2-tanaffusda kabinetimga kiring, birga reja tuzamiz.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-1.5 text-center text-sm font-semibold text-accent-fg">
              <span className="rounded-lg bg-accent-soft py-2">✍️ Javob yozish</span>
              <span className="rounded-lg bg-accent-soft py-2">📜 Butun suhbat</span>
            </div>
          </div>
        </div>
      </div>
      <figcaption className="mt-4 text-center text-base text-muted">Javob bildirishnomaning o‘zida keladi.</figcaption>
    </figure>
  );
}
