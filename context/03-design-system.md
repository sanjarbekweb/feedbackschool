# 03 · Design system — calm messenger

The product is a school's private help line. Its users are teachers, a director and a psychologist who are often on a phone between lessons, and the people who write to them: students aged 10–17, parents and teachers.

**Direction (owner, 2026-12-11):** "not maximalistic; good design like Instagram, Telegram or Twitter, so people stay in the app". The dashboard looks and behaves like a messenger they already use every day: neutral surfaces, one blue for actions, a chat list, round buttons, no decoration. The earlier "Daftar" look (highlighter marker, squared paper, yellow dots, heavy cards and shadows) is retired. **No emojis or stickers anywhere**, in the bot or the website; icons only where they help find something.

## References and what we took from them
Pinterest and Mobbin need a login and Godly redirects to a generic gallery, so these are named patterns, not copied screens.
- **Messaging apps (Telegram, iMessage)**: chat bubbles with a clear owner, day separators, a composer that is always visible. Staff already know this pattern.
- **Calm well-being apps (Headspace, Finch, Calm), the kind collected on Mobbin and Pinterest**: soft surfaces, generous spacing, nothing shouts except what really needs action.
- **Apple HIG and Things**: 44 px touch targets, one primary action per screen, plain labels.
- **Editorial sites on Godly**: large confident type on the landing page, used as the visual element instead of illustrations.

## Tokens (`apps/frontend/app/globals.css`)

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` | `#F4F5F7` | `#000000` | Page background, chat background |
| `surface` / `surface-2` | `#FFFFFF` / `#F0F2F5` | `#121316` / `#1E2024` | Lists, sidebar, incoming bubbles / fields, chips, secondary buttons |
| `fg` | `#111418` | `#F1F3F5` | Text |
| `accent` | `#006ADC` | `#4DA0FF` | Primary actions, staff bubbles, links, the "waiting" dot and counters |
| `success` | `#168048` | `#4AD28C` | Answered |
| `danger` | `#C41E3A` | `#FF7088` | Urgent, destructive |
| `cat-*` | | | Topic colours in charts only (`CATEGORY[..].color` = `rgb(var(--cat-…))`) |

All text/background pairs meet WCAG AA (4.5:1) in both themes. Dark mode is true black (OLED), like Telegram and Instagram. No raw hex or Tailwind palette colours in pages.

## Type
- **Onest** (self-hosted with `next/font`, Latin + Latin-ext + Cyrillic). It was designed for public-service interfaces: open shapes and readable at small sizes on cheap phones. One family only; hierarchy comes from size and weight.
- Scale (rem): 0.875 meta · **1 body (16 px min)** · 1.125 card title · 1.5 section · 2–2.5 page title · 3–4.5 landing headline.
- Line length ≤ 70 characters for prose. Sentence case everywhere. No all-caps labels, no monospace for data.

## Layout
- Dashboard: sidebar (lg+) / bottom tab bar (below lg). Content max 72 rem.
- **Sections (admins).** The Panel button opens "Qaysi bo‘limga kirasiz?" for admins (the principal, the owner): Barcha bo‘limlar + one row per role with its waiting count. The choice is sent as `X-Section`; the top-bar title is the section and tapping it switches. Staff with one role go straight to their cases.
- **Phones (installed app first), minimal**: 4 tabs (Kutmoqda = home, Murojaatlar, Yozganlar, Ko‘proq); everything else goes in the "Ko‘proq" bottom sheet, not a hamburger drawer. Top bar = role name + "Aa" only (connection line only when not live). Lists run edge to edge (`.flat-list`) and read like a chat list: grey circle (class, or first letter), name (+ "· ota-ona" / "· o‘qituvchi"), time (blue when waiting); second line = the last message ("Siz: …" for staff replies), "Shoshilinch ·" in red when urgent, blue dot when waiting. Tabs: active = bold icon and dark label, no pill. Home on phones = headline + queue + recent; numbers, calendar and topics only from `sm` up. Filters: search + status chips; topic and order behind the sliders button. Respect `env(safe-area-inset-*)` on every edge-touching bar. Touch targets ≥ 44 px, inputs ≥ 16 px (no iOS zoom). One-tap chips instead of dropdowns where there are ≤ 5 choices. List rows stay two lines. Chat is full screen with its own back button; actions in a ⋮ menu. Pull-to-refresh on list pages.
- **Home = the waiting queue.** First thing on the page: who is waiting and for how long ("3 soatdan beri kutmoqda"), oldest first. Numbers are a one-line summary, not a wall of KPI cards.
- Chat: student on the left (surface), staff on the right (accent), day separators ("Bugun", "Kecha"), time small at the bottom right of each bubble; the header already says who is who. Header: name (up to 2 lines), then "7-B · status · topic · #case", then Aa and ⋮. Ready-made phrases sit behind the quote button left of the reply box.

## Text size
One app-wide setting per device, for staff who see poorly: Odatiy 100 % · Katta 112.5 % · Juda katta 125 % · Eng katta 137.5 % of the root size (`lib/text-size-script.ts`, stored as `fs-text-size`, applied before paint by the head script). Reached from the "Aa" button (top bar and chat header), the Ko‘proq sheet and Sozlamalar. Everything is rem-based so it all grows; exceptions on purpose: tab labels stop at 15 px and the chat's round buttons at 52 px so 375 px phones never overflow. Check new screens at "Eng katta".
- Landing page (`/`): headline + a phone-sized mock of a real bot conversation (the most characteristic thing in this product), then the three real steps (this is a genuine sequence, so it is numbered), who you can write to, privacy promise, and two doors: "Botni ochish" for students and "Xodimlar kirishi" for staff.

## Components (`apps/frontend/components/ui.tsx`)
Button (primary / secondary / ghost / danger, 44–48 px), Card, CardHeader, PageHeader, Page, Badge, StatusBadge, CategoryBadge, CaseId, Stat, Loading, EmptyState, Alert, Pagination, WaitTime. Use these; do not hand-roll a button or a card in a page.

## Motion
One orchestrated moment per page at most (landing hero conversation appears message by message). Otherwise motion only answers an action: sheet open, message sent, pull-to-refresh. `prefers-reduced-motion` turns it off.

## Bot UX writing (Telegram)
- Uzbek Latin, warm, short. "Siz" form. One instruction per screen, placed last.
- Multi-step flows show the step: "1/3 · Kimga yozasiz?".
- Name people by role ("Psixolog"), never "Mutaxassis" or "xodim".
- Confirmation repeats the action's name: button "Yuborish" → "Yuborildi".
- Errors say what happened and what to do: "Xabar juda uzun (4000 belgigacha). Qisqartirib, qayta yuboring."
- **No emojis or stickers** (owner, 2026-12-11). Bold for the one thing to notice. Old emoji button labels are still accepted (`labels()` in texts.ts) so keyboards on people's phones keep working until /start.
- The person's name comes from their Telegram profile (first + last name, cleaned); the bot asks for it only when the profile has no usable name.
- All strings live in `apps/backend/src/telegram/bot/texts.ts`.
