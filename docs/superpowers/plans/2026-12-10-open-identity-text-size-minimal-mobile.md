# Open identity, text size, minimal phone UI — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Staff see each student's name + class; staff can enlarge all panel text; the phone panel is quieter.

**Architecture:** Two nullable columns on `users`, filled by a two-question gate in `StudentFlow` before any send.
Shared types carry `fullName`/`className` to the panel. Text size = a root font-size scale stored in
`localStorage`, applied by the existing pre-paint head script. Phone layout changes are confined to `< lg`.

**Tech Stack:** NestJS + Prisma + grammY (backend), Next.js App Router + Tailwind + TanStack Query (frontend), Jest.

**Spec:** `docs/superpowers/specs/2026-12-10-open-identity-text-size-minimal-mobile-design.md`

## Global Constraints
- All bot strings in `telegram/bot/texts.ts`; all user input escaped with `escapeHtml` before HTML messages.
- Staff Telegram notifications keep case number + topic only (no name, no text).
- Migration additive: `ALTER TABLE "users" ADD COLUMN "full_name" TEXT, ADD COLUMN "class_name" TEXT` (check the
  table's column naming convention in `init` first and match it).
- Web: Tailwind tokens only, ≥ 44 px targets, every `useEffect` body in braces.
- Text-size steps: `[1, 1.125, 1.25, 1.375]`, labels `Odatiy · Katta · Juda katta · Eng katta`, storage key `fs-text-size`.
- No horizontal overflow at 375 px on the largest step.
- Never run the bot against the real token / real DB (rule 12). Migration is applied in production only on deploy, with the owner's OK.

## Review Focus
- Student types a sticker/photo while asked for their name → re-ask, don't crash or save empty.
- Class typed as `7b`, `7 - B`, `11 "A"`, `7` → normalised `7-B`, `7-B`, `11-A`, `7`; `0`, `12`, `abc` → rejected with a hint.
- Existing student with open conversation taps "✍️ Javob yozish" from a notification → asked name/class first, then lands in the reply state for that same conversation.
- Panel list cached before the name was set → name shows within one refresh (cache tag invalidated).
- Students without a name (older rows) → readable fallback, never "null".

---

### Task 1: Data + shared types + server reads

**Files:** Modify `apps/backend/prisma/schema.prisma` (User), create `apps/backend/prisma/migrations/20261210000000_student_name_class/migration.sql`,
modify `packages/types/src/index.ts` (`User`, `StudentReference`, `StudentDirectoryItem`), `apps/backend/src/users/users.service.ts`,
`apps/backend/src/conversations/conversations.service.ts`.

**Produces:**
- Prisma `User.fullName String? @map("full_name")`, `User.className String? @map("class_name")` (match convention).
- `StudentReference = { studentIdentifier: string | null; fullName: string | null; className: string | null }`; same two fields on `StudentDirectoryItem`.
- `UsersService.updateStudentProfile(telegramId: string, data: { fullName?: string; className?: string }): Promise<User>` — updates, refreshes `studentCache`/`telegramUserCache`, invalidates cache tags `conversations` (inject `InMemoryCacheService`).
- `findAll`/`findOne`/`listStudents` select `fullName`, `className`. `findAll` search: `OR` caseId contains, student.fullName contains (insensitive), student.className contains.

- [ ] Steps: edit schema, write migration SQL, `prisma generate`, update types, selects and search; build types; backend `tsc`.

### Task 2: Bot profile gate (TDD)

**Files:** Modify `apps/backend/src/telegram/types/session.ts`, `telegram/bot/texts.ts`, `telegram/bot/student.flow.ts`, `telegram/bot/staff.flow.ts`; create `telegram/bot/student-profile.ts`; test `telegram/bot/student-profile.spec.ts` and extend `telegram/telegram.spec.ts`.

**Produces:**
- `BotState.AWAITING_NAME`, `BotState.AWAITING_CLASS`; session `afterProfile?: 'compose' | \`reply:${string}\``.
- `student-profile.ts`: `parseFullName(raw: string): string | null` (trim, collapse spaces, 3–60 chars, ≥1 letter); `parseClassName(raw: string): string | null` (number 1–11, optional single letter, upper-case, joined with `-`).
- Texts: `S.askName` ("1/2 · Ism va familiyangizni yozing"), `S.askClass` ("2/2 · Sinfingizni yozing, masalan 7-B"), `S.badName`, `S.badClass`, `S.profileSaved(name, cls)`, `BTN.editProfile` ("✏️ Ism va sinfni o‘zgartirish"); welcome/help/writeMessage lose anonymity promises and say staff see name + class. `T.caseHeader` student shows `Name · 7-B`.
- Flow: `sendRecipients` and `startFollowup` call `requireProfile(ctx, after)` first; when name/class missing it sets `AWAITING_NAME` + `afterProfile` and asks. Message handler routes the two new states. After class saved → continue with `afterProfile`. `student:profile` button (help screen) re-asks both with `afterProfile` unset → back to home.

- [ ] Tests (`student-profile.spec.ts`): `parseClassName('7b')==='7-B'`, `('7 - B')==='7-B'`, `('11 "A"')==='11-A'`, `('7')==='7'`, `('0')`/`('12')`/`('abc')` → `null`; `parseFullName('  aziza   karimova ')==='aziza karimova'`, `('ab')`→null, `('12345')`→null.
- [ ] Tests (`telegram.spec.ts`): student without fullName taps "✍️ Yangi xabar" → reply contains "1/2"; name then class → `updateStudentProfile` called with `{fullName}` then `{className:'7-B'}` and recipients screen shown; student with profile goes straight to recipients; reply button without profile → after class, state is `AWAITING_FOLLOWUP_MESSAGE` with that conversation id.
- [ ] Implement, run `pnpm --filter @psychology/backend test`, `tsc`, lint.

### Task 3: Panel identity + copy

**Files:** `apps/frontend/lib/labels.ts`, `components/conversation-list.tsx`, `app/dashboard/conversations/[id]/page.tsx`, `app/dashboard/students/page.tsx`, `app/page.tsx`, `app/login/page.tsx`.

**Produces:** `studentName(c)` → fullName or `'Ismi kiritilmagan'`; `studentClass(c): string | null`; `studentLine(c)` → `"Aziza Karimova · 7-B"`. Anonymity copy replaced (landing privacy cards say who sees what; login card; students page note; chat aside). Search placeholder "Ism, sinf yoki #raqam".

### Task 4: Text size

**Files:** create `apps/frontend/lib/text-size.ts`, `components/text-size-control.tsx`; modify `app/layout.tsx` (head script), settings page, `components/mobile-nav.tsx` (sheet), chat page header.

**Produces:** `TEXT_SIZES`, `useTextSize(): { step: number; setStep(n): void }` (writes `localStorage['fs-text-size']`, sets `document.documentElement.style.fontSize = \`${16*scale}px\`` — on ≥1536 px keep the existing media-query growth by multiplying the base it computes; simplest: set CSS var `--text-scale` and change `html { font-size: calc(16px * var(--text-scale,1)) }` in each media rule). `<TextSizeControl compact? />`: A− · label · A+ buttons (44 px). Chat header "Aa" toggles a popover with it.

### Task 5: Minimal phone layout

**Files:** `components/mobile-nav.tsx`, `components/navbar.tsx`, `components/conversation-list.tsx`, `app/dashboard/page.tsx`, chat page.

- Tabs: Kutmoqda(`/dashboard`, badge) · Murojaatlar · O‘quvchilar · Ko‘proq; `/dashboard/unanswered` stays reachable (sidebar, Ko‘proq not needed since home is the queue).
- Home `< lg`: compact headline, queue, recent; stats/calendar/topics `hidden lg:grid`; no InstallCard on home.
- `CaseRow` on phones: name + class bold, time right, line 2 muted "Mavzu · wait/status"; waiting dot; no CaseId/badges below `sm`. Lists not framed on phones.
- Filters: search + status chips; topic + order behind "Saralash" toggle on phones.
- Navbar: title only; status pill only when offline/reconnecting.
- Chat: header name + class, status as small text, Aa, ⋮; starters behind "Tayyor iboralar" button.

### Task 6: Verify + docs
- [ ] Full check list from `04-code-standards.md`.
- [ ] Browser preview against mock API at 375 px, light/dark, each text-size step: no overflow; screenshots.
- [ ] Update `02`, `03`, `06` (rule 2 → owner decision 2026-12-10), change log in `01`.
