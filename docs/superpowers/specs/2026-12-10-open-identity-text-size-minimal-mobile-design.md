# Open identity, text size control, minimal phone UI — design

Date: 2026-12-10 · Owner request: "improve the design, mobile UI/UX is not good, be minimalistic; add text-size
adjusting on chat because my mom can't see small text on her phone; make it not anonymous, I want the bot to be open."

## Intent
- Staff (one of them reads the panel on a phone and needs big text) must be able to read comfortably.
- The phone panel should feel calm: one thing per screen, less chrome.
- Staff should know which student wrote. Owner chose **name + class**, asked by the bot.

## Goals / non-goals / anti-goals
- Goals: name + class on every case (bot and panel); one text-size control, easy to reach from the chat; a
  quieter phone layout.
- Non-goals: desktop redesign (it inherits shared components but keeps its layout); verifying names against a
  school register; student-side web UI.
- Anti-goals: students surprised that staff now see their name (every anonymity promise is rewritten);
  breaking the 375 px layout at the largest text size; names on staff lock screens.

## Approaches considered
1. **Text size: one app-wide setting (chosen).** Scales the root font size; everything is rem-based, so the
   whole panel grows. Quick access from an "Aa" button in the chat header, also in Sozlamalar and Ko‘proq.
   One concept for a non-technical user.
2. Chat-only size. Fixes the bubbles but leaves lists, buttons and headers small. Rejected: she reads lists too.
3. Two separate settings (chat + app). Most flexible, but two controls that look alike confuse. Rejected.

Identity: asking the student (chosen by owner) vs. reading the Telegram name (nicknames, unreliable).

## Design

### 1. Open identity
- **DB** (additive migration): `users.full_name TEXT NULL`, `users.class_name TEXT NULL`.
- **Bot**: before a student sends anything (new message or reply), if name or class is missing:
  "1/2 · Ism va familiyangizni yozing" → "2/2 · Sinfingizni yozing, masalan 7-B" → then the flow they started.
  Validation: name 3–60 chars, at least one letter; class like `7-B`, `11A`, `5 «A»` normalised to `7-B`
  (number 1–11, optional letter, upper-case). Help screen gets "✏️ Ism va sinfni o‘zgartirish".
  Session remembers what to continue with (`afterProfile`).
- **Copy**: welcome/help say "Xodimlar ismingiz va sinfingizni ko‘radi". Landing, login, O‘quvchilar page and
  chat side panel lose every anonymity promise.
- **Staff bot**: case view shows "Aziza Karimova · 7-B" instead of `#S-…`.
- **Staff notifications stay case number + topic only** (rule 5): a name on a lock screen in the staff room
  would tell others who went to the psychologist. *(Claude's call; easy to change.)*
- **Panel**: `studentName()` → "Aziza Karimova", class shown next to it; students without a name yet show
  "Ismi kiritilmagan" with the old code. Search also matches name and class. O‘quvchilar list shows name + class.
- **Rule 2** in `06-rules.md` rewritten with the owner's decision.

### 2. Text size
- 4 steps: Odatiy 100 % · Katta 112.5 % · Juda katta 125 % · Eng katta 137.5 % of the root size.
- Stored in `localStorage` (`fs-text-size`), applied before first paint by the existing inline head script
  (same as the theme), so no flash.
- "Aa" button in the chat header opens a small panel: A− · current step name · A+, with live preview.
  Same control in Sozlamalar and in the Ko‘proq sheet.
- Must hold at 375 px on the largest step: no horizontal overflow, tab labels may shrink to icons only.

### 3. Minimal phone UI (below `lg`)
- **Tabs 5 → 4**: Kutmoqda (home = the queue) · Murojaatlar · O‘quvchilar · Ko‘proq. Statistika, Javob
  berilganlar, Sozlamalar stay in Ko‘proq.
- **Home on phones**: one line "3 ta o‘quvchi kutmoqda" + the queue + "So‘nggi murojaatlar". Stats card,
  calendar and topic chart hidden on phones (they live in Statistika). Install card only in Ko‘proq/Sozlamalar.
- **Rows**: name (bold) + class, time on the right; second line plain muted text "Shaxsiy · 3 soat kutmoqda".
  No case-number chip, no badges on phones; a small yellow dot marks waiting. Lists sit flat on the page
  (no card frame) on phones.
- **Filters**: search + status chips visible; topic and order behind one "Saralash" button.
- **Top bar**: page title only; connection pill only when offline.
- **Chat**: header = back · name + class (status as small text) · Aa · ⋮. Starter phrases behind a small
  "Tayyor iboralar" button instead of an always-visible row.

## Left to the builder
Exact spacing, icon choice, wording polish within the bot style guide; tests for the profile gate and
validation; updating `02`/`03`/`06` context files and the change log.
