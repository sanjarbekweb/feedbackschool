# 01 · Plan and progress

The plan we work from, and the record of what has changed. **Read this first in every session.**
Update the tracker at the bottom after each meaningful change. Never start a phase before the one above it is ✅, unless the owner says so.

Legend: ✅ done · 🔄 in progress · ⏳ next · ⛔ blocked (waiting on owner) · 💡 idea / needs owner decision

---

## Goal

A school support system where **students, parents and teachers write privately to the school's staff (Direktor, Psixolog, Maslahatchi, MMIBDO‘, O‘TIBDO‘) through one Telegram bot**, staff answer from the same bot or from the web dashboard, and the student sees the answer immediately and understands it without effort.

Success means:
1. One bot. A student, a teacher and the principal all open the same bot; it shows each person the right menu.
2. A student reads a staff answer **in the notification itself**, without extra taps.
3. Bot texts are short, warm, and plain Uzbek. Every screen says what to do next.
4. The dashboard is calm, readable, and puts "who is waiting for an answer" first.
5. Every interaction feels instant (bot replies < 300 ms perceived, dashboard pages < 1 s).

## Phases

| # | Phase | Status |
|---|-------|--------|
| 0 | Context files (these six) + root `CLAUDE.md` pointer | ✅ |
| 1 | One unified bot: role-based routing, staff bot retired | ✅ |
| 2 | Bot copy rewrite + "reply arrives in the notification" UX | ✅ |
| 3 | Design system refresh (tokens, typeface, components) | ✅ |
| 4 | Website: public landing page, dashboard home = waiting queue, chat polish | ✅ |
| 5 | Verification: typecheck, lint, unit tests, production build | ✅ |
| 5a | Installable app (PWA) + phone-first staff panel | ✅ (real iPhone/Android install not yet tried) |
| 6 | Run the bot locally against a test token and test DB, end-to-end | ⏳ needs a test bot token from the owner |
| 7 | Railway: owner buys Hobby plan → deploy, set `BOT_TOKEN`, webhook, migrations | 🔄 plan paid 2026-12-10 |
| 8 | Security: no passwordless dashboard login | ✅ role picker removed 2026-12-11 (Panel in the bot, or email + password) |

### Phase 7 checklist (owner confirmed the Railway plan is paid, 2026-12-10)
- [x] Railway service env: `BOT_TOKEN` (= the old student bot token), `STAFF_BOT_TOKEN` and `STUDENT_BOT_TOKEN` removed; webhook, DB and JWT vars kept. `CORS_ORIGIN` is unset on purpose: since 2026-12-11 the API allows exactly the `DASHBOARD_URL` origin (`https://feedbackschool.vercel.app`); the old `*.vercel.app` wildcard is gone.
- [x] Deploy; `/api/health` green, logs show `bot webhook registered at …/api/telegram/bot`, migrations applied.
- [x] Old staff bot (@staff25botfeedbackbot): `deleteWebhook` done. **Owner:** tell staff to use @feedbackschool25bot (optionally revoke the old token in @BotFather).
- [x] Vercel (project `feedbackschool`): `NEXT_PUBLIC_API_URL` → Railway; `NEXT_PUBLIC_BOT_USERNAME=feedbackschool25bot` added (Production + Preview), production rebuilt.
- [ ] Smoke test with real people: student writes → staff gets notification → staff replies → student sees reply text in the notification. **Owner** (needs real Telegram accounts).
- [ ] Railway CLI warns that `railway.json` (Config as Code) is deprecated in favour of `.railway/railway.ts`; deploys still use the Dockerfile today. Migrate before Railway stops reading it.
  - [x] `.railway/railway.ts` written (2026-12-11), same build, healthcheck and restart policy as `railway.json`; variables unmanaged.
  - [ ] ⛔ **Owner:** add the `railway` npm SDK at the repo root (`pnpm add -Dw railway`, changes `package.json` + lockfile) so `railway config plan` can run; review the plan; `railway config apply`; deploy; check `/api/health`; then delete `railway.json` (not before: the builder still reads it from the repo root). Railway stops reading legacy config on 2027-01-01.

## Rules for working through the plan
- One phase at a time; finish, verify, record, then move on.
- If a change touches architecture, design or rules, update the matching context file **in the same change**.
- Anything that needs the owner (money, real tokens, production DB, deleting data) is written here as ⛔ and asked, never assumed.

---

## Change log (newest first)

### 2026-12-11 · Staff enter the panel from the bot, never with a password
Owner: "staff who use the bot must not have to enter login and password; they must be able to enter".
- Staff keyboard now starts with **Panelni ochish** (also `/panel`). It answers with two buttons: **Telegramda ochish** (Mini App, signed launch data, as before) and **Brauzerda ochish (kompyuter)**: a personal one-time link `DASHBOARD_URL/kirish#<code>`, 5 minutes, single use (`auth/login-links.ts`, `POST /api/auth/link`, audit method `BOT_LINK`). The code is in the URL fragment, so it never reaches server logs, and the page removes it from the address bar at once. Pressing the button also restores the menu button.
- `/login` now says "Parol kerak emas" and points to the bot; email + password is folded under "Telegramsiz administrator kirishi" (for an admin account with no Telegram). `/tg`'s error no longer offers a password.
- Last emoji leftovers in the staff flow removed ("Administrator").
- Checks: backend tsc + lint + Jest 122/122, frontend tsc + lint + build; browser check against the local fake API: valid link → section picker, broken link → clear message, login page at 375 px. Not deployed.

### 2026-12-11 · Panel section picker, Telegram names, no emojis, calm messenger design
Owner asked: Panel must ask "which section" instead of opening Psixolog; take names from Telegram profiles; keep one list of the teachers' group leaders; no emojis or stickers; a calm Instagram/Telegram-style design that is fast on phones.
- **Panel → section picker.** Admins (the principal, the owner) land on "Qaysi bo‘limga kirasiz?" (Barcha bo‘limlar + each role with its waiting count); one tap opens that section. Sent as `X-Section`, applied server-side to lists, calendar, statistics and live events for ADMIN only. Root cause of "it shows Psixolog": `resolveDutyRole` picked the first active role for admins; it now shows the chosen section or "Barcha bo‘limlar". Staff with one role go straight to their cases. `/tg` and `/login` now navigate client-side with the user already loaded (no full reload, no second `/me`).
- **Bot.** Name from the Telegram profile (first + last, emojis stripped); asked only if unusable, so teachers usually answer nothing. All emojis removed from `texts.ts`; old emoji keyboard labels still accepted. Flood limit: 5 new cases per person per 30 min, 30 follow-ups per 10 min.
- **Teachers' group list.** New table `group_members` (migration `20261212000000_group_members`, additive). Filled from the group admins on every start, join/leave messages, people writing in the group and positive checks; the bot asks Telegram only about unknown people. Group admins ("leaders") are listed in Sozlamalar with a one-tap "Tanlash" into the staff form. Limit: Telegram never gives bots a full member list.
- **Review fixes.** `?token=` stripped from request logs; header token wins over an old cookie; `provision-admin` no longer bumps `credentialVersion` when nothing changed (redeploys stopped signing the admin out); admins removed from `ADMIN_TELEGRAM_IDS` become staff and are signed out (only when the list is non-empty); the ownership guard now applies the own-case rule to admins too and accepts `#caseId`; `PATCH /conversations/#caseId` no longer 500s; dead outbox jobs are logged by kind before deletion; a new message clears only that chat's message cache.
- **Design.** New neutral tokens (true-black dark mode), chat-list rows with last-message preview (`ConversationListItem.lastMessage`, one extra batched query per page), round buttons, flat chips, no marker/paper grid/shadows, Telegram-style bubbles with the time inside, simple one-column sign-in (`/login` first load 162 → 121 kB). Topic colours moved to `--cat-*` tokens.
- Checks: types build, backend tsc + lint, backend Jest 116/116 (16 suites), frontend tsc + lint + build. Browser check against a local fake API (never the real one) at 375 px light/dark and 1440 px: picker, scoped dashboard, chat, sign-in; no overflow, no console errors.
- **Not yet live.** Needs commit + deploy; the migration runs on deploy. For the leaders list the bot must be in the teachers' group (it reads admins on start); for join/leave messages to arrive, keep it a member.

### 2026-12-11 · Security: three critical holes closed (from the full-project review)
- **Owner:** "Yes, fix them" (after the review listed them as critical).
- **1. Passwordless staff login removed.** `POST /api/auth/role-login` gave anyone on the internet a staff token for any role (read every case with names, reply to students through the bot as that role, close cases), and signed them in as an arbitrary real staff account. Endpoint, `AuthService.roleLogin` and `RoleLoginDto` deleted; the role constants moved to `auth/staff-roles.ts`. Staff sign in with the bot's "Panel" button (Telegram-signed) or, on a computer, email + password (`POST /api/auth/login`, given by the admin in Sozlamalar). `/login` now shows a link to the bot and the email/password form; the "Rolni almashtirish" buttons (navbar, Ko‘proq sheet) are gone, "Chiqish" stays. Email login now also returns `staffRoleId` and `displayName`.
- **2. `POST /api/conversations` removed.** Any staff token (including one from #1) could open a case in the name of any Telegram ID and then make the bot message that person. The dashboard never used it; students cannot use the REST API. `ConversationsService.createConversation(dto, sourceKey)` is now bot-only and always takes the sender's Telegram ID.
- **3. CORS/CSRF: exact origins only.** Any `*.vercel.app` site was allowed with credentials, so a page anyone can publish could read the API with a staff member's cookie. Now `common/allowed-origins.ts`: `CORS_ORIGIN` entries + the `DASHBOARD_URL` origin; localhost only outside production. Railway needs no env change (`DASHBOARD_URL` is already the dashboard). Vercel *preview* deployments can no longer call the production API (add them to `CORS_ORIGIN` if ever needed).
- Tests: auth routes contain no `role-login`; conversations controller has no POST; origin policy (dashboard allowed, other vercel.app / look-alike / localhost-in-production refused, no-Origin allowed, list parsing, dev localhost). Checks: types build, backend tsc + lint + Jest 107/107, frontend tsc + lint + build (`/login` 4.07 kB). Browser (fake API, 375 px and desktop): `/login` shows the bot link and form, posts to `/api/auth/login`, error shown, no overflow. **Not verified**: against the real API (local `.env` points at the real bot and DB, rule 12). Nothing committed or deployed.
- **Live** (owner: "Commit and deploy"): commit `6f33b8f` pushed to main. Railway deploy `65f15189` SUCCESS (no pending migrations, webhook registered, no "no dashboard origin" warning); Vercel production Ready. Checked from outside: `/api/health` 200; `POST /api/auth/role-login` 404; `POST /api/conversations` 404; unauthenticated list 401; preflight from `https://feedbackschool.vercel.app` allowed, from `https://evil.vercel.app` and `http://localhost:3000` no `Access-Control-Allow-Origin`; live `/login` serves the bot link + email form. Follow-up in the same go-live: a refused origin answered the preflight with 500 (the CORS callback threw); now it gets no CORS headers instead.
- **Owner, after deploy:** tokens already issued by role-login stay valid up to 24 h. To end them at once, rotate `JWT_SECRET` on Railway (everyone signs in again; staff just reopen Panel). The placeholder accounts role-login created (`<role>@maktab.uz`, no password, no Telegram) can no longer sign in; delete or keep them (owner's call, rule 14).
- Still open from the review (not done here): token in the SSE URL is written to request logs; token also kept in `localStorage`; admin provisioning logs the admin out on every deploy; no way to demote an admin; no per-user rate limit in the bot; dead notification jobs dropped silently.

### 2026-12-11 · Staff can write as a parent (design A, owner's pick)
- **Why:** staff are often parents of students. Before this, an active staff account always got the staff screens: no way to write, and the `student:*` buttons on replies to their own earlier parent cases were silently dropped.
- **Bot:** the staff keyboard has a new row "👨‍👩‍👧 Ota-ona sifatida yozish". It sets `session.asParent` (kept by `kit.reset`) and routes that staff member to StudentFlow (`SchoolBot.chooseMode`). Any `student:*` button switches to parent mode as well. "⬅️ Xodim paneliga" (on the parent keyboard) or `/start` switches back. In parent mode the kind is always PARENT ("Siz kimsiz?" is skipped; answers of another kind are dropped), and "✏️ Ma’lumotlarimni o‘zgartirish" starts from the name. The profile is saved on the staff member's own `users` row; no migration.
- **Privacy:** staff and admins never see, open or answer a case they wrote (`conversationScope` / `assertConversationAccess` exclude `studentId = self`), and the outbox does not notify them about it. Colleagues see them like any parent ("Ism · ota-ona (Bola, 7-B)"), never their role or staff name.
- **Decisions taken by default** (the owner can change them): (1) parent mode hides the staff member's own role from "Kimga yozasiz?", because nobody in that role could answer (often they are the only one); (2) staff write only as a parent, not as a teacher.
- **Not changed:** dashboard counts (statistics, calendar) still include a staff member's own parent cases in their role's numbers (counts only, no content; these are cached per role). The "students" directory lists only `role = STUDENT` accounts, so a staff parent does not appear there.
- Tests: routing on and off, non-staff unaffected, kind forced to PARENT, own role hidden and refused, edit starts at the name, access fence for staff and admins, no staff notification about their own case. Checks: types build, backend tsc/lint/test (101), frontend tsc/lint/build all pass. Not tried with real Telegram accounts. Nothing committed or deployed.

### 2026-12-11 · Railway config moved to `.railway/railway.ts`
- Railway CLI 5.71.0 warns that Config as Code (`railway.json`) is deprecated; legacy files stop being read on 2027-01-01.
- Ran `railway config migrate --apply --variables unmanaged` (writes a file only; nothing changed on Railway). Generated `.railway/railway.ts` for service `feedbackschool` (project `exquisite-magic`): Dockerfile build, healthcheck `/api/health`, timeout 120, one replica in `sfo` (read from the live service), GitHub source `main`.
- The migrate command dropped the restart policy; added by hand from the SDK types (`railway` npm 3.22.0): `deploy: { restartPolicyType: "ON_FAILURE", restartPolicyMaxRetries: 5 }`. No start command on purpose: the Dockerfile `CMD` (migrate → provision admin → API) stays the start. Env vars untouched (`variables: { managed: false }`).
- `railway.json` kept: `railway config migrate status` shows no stored Config File path, so the builder reads `railway.json` from the repo root until it is deleted. Deleting it before `railway config apply` would lose the restart policy and healthcheck on the next deploy.
- **Not verified**: `railway config plan` (needs the `railway` npm SDK in the repo, an owner decision since it changes the lockfile the Docker build uses). Nothing applied, deployed, committed or pushed.

### 2026-12-11 · Teachers recognised by the teachers' Telegram group
- Owner (via a side session): the bot was added to the teachers' group "25-Iqtidorli maktab" (77 members); everyone in it is a teacher and should skip "Siz kimsiz?".
- **Bot**: `telegram/bot/teacher-group.ts`. When someone with no kind writes, `StudentFlow.requireProfile` asks Telegram `getChatMember(TEACHERS_CHAT_ID, user)`; creator/administrator/member (or restricted but still a member) → saved as `kind = TEACHER`, then only the name is asked. Answers cached 10 min per person (the "no" too); any Telegram error = "no", so the normal question shows. Never overrides a kind already chosen; "✏️ Ma’lumotlarimni o‘zgartirish" still lets a misdetected person pick another kind. These are writers, not STAFF accounts.
- **Env**: `TEACHERS_CHAT_ID` (Railway). Unset or not a negative group id = off.
- **Groups**: `SchoolBot` now drops every non-private update up front (`bot.drop`). Checked: the session middleware already did this, so nothing reached a flow from the group before either.
- **Live** (owner: "Yes, go live"): `TEACHERS_CHAT_ID` set on Railway, commit `b5227e0` deployed (`b7856fa4`), webhook registered, `/api/health` 200, no config warning. Telegram `getChatMember` for the bot itself in the group answers `member`, so membership checks work. Still to do: a real teacher from the group taps ✍️ Yangi xabar and is asked only the name.
- Railway CLI says Config as Code (`railway.json`) support ended 2026-12-01; deploys still work today. Migrate (`railway config migrate`) before it breaks.
- **Verified**: backend tsc + lint, Jest 93/93 (new: group update ignored, id parsing, member statuses, cache + error, teacher skips the question, chosen kind kept). **Not verified**: real `getChatMember` against the group (needs the env var and a deploy).

### 2026-12-11 · Parents and teachers write through the bot too
- Owner: "teachers and parents can also message through the bot. Don't assume all users are students." Agreed design: the bot asks "Siz kimsiz?" (O‘quvchiman / Ota-onaman / O‘qituvchiman) once. Student: name + class. Parent: own name + child's name + child's class. Teacher: name only. Owner: "good strategy, do it."
- **DB**: migration `20261211000000_sender_kind` (additive): enum `PersonKind`, `users.kind`, `users.childName`; backfills `kind = STUDENT` for everyone who already gave name and class. Everyone who is not staff stays `role = STUDENT` (access rules unchanged). Not applied to production yet: it runs on the next deploy.
- **Bot**: new state `AWAITING_KIND` (buttons) and `AWAITING_CHILD_NAME`; step counters per kind ("1/2 · Ismingiz", "2/3 · Farzandingiz", teachers no counter). "✏️ Ma’lumotlarimni o‘zgartirish" starts again from "Siz kimsiz?". Switching kind drops answers that no longer apply (teacher: class and child; student/teacher: child). Logic in `telegram/bot/student-profile.ts` (`missingStep`, `stepAfter`, `describePerson`). Staff case view: "👨‍👩‍👧 Dilnoza Karimova · ota-ona (Aziza Karimova, 7-B)", messages signed "Ota-ona" / "O‘qituvchi". Staff texts no longer say "o‘quvchi" where it could be anyone; notifications still carry no name (rule 5).
- **Panel**: "O‘quvchilar" tab → "Yozganlar"; list rows add "· ota-ona" / "· o‘qituvchi"; the circle shows a student's class, otherwise the first letter; chat header shows "Ota-ona · child, class"; search also matches the child's name. Home, login, landing, manifest copy mention parents and teachers.
- **Verified**: types build, backend tsc + lint, Jest 87/87 (new: kind question for new people, old students skip it, student/parent/teacher sequences, edit restarts, staff view of a parent, `describePerson`); frontend tsc + lint + build (`/dashboard/students` 119 kB first load). Browser on a fake API at 375 px: lists, parent chat header, Yozganlar page, no horizontal overflow. **Not verified**: real Telegram, the migration on the production DB.
- **Live** (owner: "Yes, go live"): commit `6b19ba0` pushed to main. Railway deploy `a52f2703` SUCCESS, migration `20261211000000_sender_kind` applied, webhook registered, `/api/health` 200, unauthenticated list 401. Vercel production Ready; landing serves the new copy. Still to do: try "Siz kimsiz?" as a parent in real Telegram.
- **Not done**: a teacher who is also set up as staff always gets the staff menu, so cannot write to another role through the bot. Poster in `docs/poster/` still speaks to students only.

### 2026-12-10 · Open bot (name + class), text size control, minimal phone panel
- Owner: "improve the design, mobile UI/UX is not good, be minimalistic; add adjusting features on chat because my mom can't see small texts; make it not anonymous, I want the bot to be open." Chose **name + class asked by the bot** over the Telegram name. Design: `docs/superpowers/specs/2026-12-10-open-identity-text-size-minimal-mobile-design.md`, plan: `docs/superpowers/plans/2026-12-10-open-identity-text-size-minimal-mobile.md`.
- **Rule 2 changed** (students are named to staff). Staff notifications still carry no name (rule 5, Claude's call: lock screens in the staff room).
- **DB**: migration `20261210000000_student_name_class` (additive: `users.fullName`, `users.className`). Not applied to production yet: it runs on the next deploy.
- **Bot**: asks "1/2 · Ismingiz", "2/2 · Sinfingiz" before the first send (new message or reply) and continues where the student was; help screen shows how staff see them + "✏️ Ism va sinfni o‘zgartirish"; welcome/help/compose texts no longer promise anonymity; staff case view shows "Aziza Karimova, 7-B".
- **Panel**: names + class everywhere, search by name/class/#case; anonymity copy removed from landing, login, O‘quvchilar, chat side panel.
- **Text size**: 4 steps, "Aa" in the top bar and chat header, also in Ko‘proq and Sozlamalar; saved per device, applied before paint.
- **Minimal phone UI**: 4 tabs, edge-to-edge lists without badges, quieter top bar and home, filters behind one button, simpler chat header, phrases behind a button. Fixed in passing: the reply box showed a stray scrollbar (its auto-size effect ran before the box existed).
- **Verified**: backend tsc + lint, Jest 80/80 (new: name/class parsing 19 cases, gate before new message and before reply, escape of the name, bad class re-asked); frontend tsc + lint + build (`/dashboard` 124 kB, chat 126 kB first load). Browser on a fake API at 375 px light/dark and every text size: no horizontal overflow at "Eng katta", size survives reload; 1280 px layout unchanged. **Not verified**: real Telegram, real phones, the migration on the production DB.
- **Live** (owner: "Yes, go live"): commit `967d4b9` pushed to main. Railway deploy `7da3ceb1` SUCCESS, migration `20261210000000_student_name_class` applied, webhook registered, `/api/health` 200, unauthenticated list 401. Vercel production Ready; landing serves the new copy and the text-size script.
- **Open, owner decision** (flagged by the automatic security review after the push): (1) names are self-declared, so a student can type someone else's name; no roster check. (2) A student who wrote before 2026-12-10 under the anonymity promise and gives their name later is named on those older conversations too. **Owner decided (2026-12-10): "No, show names"**: names show on older conversations as well; no per-conversation snapshot.
- **Still promises anonymity**: `docs/poster/` ("Ismingiz ko‘rinmaydi", "maxfiy"), made in another session; needs a new version before printing.

### 2026-12-10 · A4 school poster for the bot
- `docs/poster/poster.html` (source), `poster-A4.pdf` (print), `poster-preview.png`. Daftar look: exercise-book grid with red margin line, highlighter on "yozing.", landing-page copy, QR + `@feedbackschool25bot` / `t.me/feedbackschool25bot`, roles, privacy promises, 112 line, 8 tear-off tabs with the bot handle.
- QR made with the repo's own encoder (`.agents/skills/telegram-bot/src/qr/qr.ts`). Rendered with headless Edge; one A4 page. Pinterest showed only a login wall, so references are well-known noticeboard patterns (oversized type, QR card, tear-off tabs), not specific pins.
- **Not verified**: scanning the printed QR with a phone.
- Owner found "Aytish qiyin bo‘lsa, yozing." weird → poster headline is now "Savolingiz bormi? Yozing." (landing page headline unchanged).

### 2026-12-10 · Dashboard inside the bot (staff "Panel" button + Telegram sign-in)
- Owner asked how to add the dashboard to the bot; chose the staff-only Mini App with automatic sign-in.
- **Bot**: per-chat menu button "Panel" for active staff only (set on startup for all staff chats, on staff `/start`; reset when a disabled staff member writes). Staff welcome mentions it. Global BotFather menu button deliberately not used: students would see it.
- **API**: `POST /api/auth/telegram` verifies Telegram's signed `initData` (HMAC with `BOT_TOKEN`, ≤ 1 h old) and signs in the active STAFF/ADMIN account with that Telegram ID; students, disabled and unknown accounts get 401. Throttled 10/min. Audit `STAFF_LOGIN` with method `TELEGRAM_MINI_APP`.
- **Web**: `/tg` page (1.2 kB) reads the launch data from the URL fragment, signs in, opens `/dashboard`; tells "ready/expand" to Telegram without the 70 kB SDK. The role picker at `/login` is unchanged.
- **Env**: new `DASHBOARD_URL` on Railway (e.g. `https://feedbackschool.vercel.app`).
- **Verified**: backend tsc + lint, Jest 56/56 (new: signature valid/forged/other-token/expired, staff-only login, per-chat button, removal on disable); frontend tsc + lint + build; `/tg` checked in the browser against a fake API (no data / refused / success → token stored, redirect). `.claude/launch.json` now uses `pnpm exec` (global `npx` is broken on this PC). **Not verified**: opening the Panel inside real Telegram (needs deploy).
- **Live** (owner: "Yes, go live"): `DASHBOARD_URL=https://feedbackschool.vercel.app` set on Railway, commit `8d14a24` deployed (`81a0e402`), health green. Telegram reports the Panel button (`web_app` → `/tg`) on all 3 admin chats while the bot-wide menu stays `commands`; forged `initData` gets 401; `/tg` serves 200 on Vercel. Still to do: open the Panel in real Telegram as staff.
- Phase 8 note: once staff use the Panel, the passwordless role picker at `/login` could be turned off — owner decision.

### 2026-12-10 · Phase 7: production live on the unified bot
- Push `1366fd2` auto-deployed on Railway (service `feedbackschool`, project `exquisite-magic`); migrations `20261120000000_slim_indexes` and `20261203000000_mark_delivered_staff_replies` applied, admin provisioned.
- Env: `BOT_TOKEN` set from the student token (copied server-side, never printed); `STAFF_BOT_TOKEN` and `STUDENT_BOT_TOKEN` deleted; redeployed (`9877df9a`), health green, webhook `…/api/telegram/bot` registered with 0 pending updates and no errors.
- Old staff bot webhook deleted. Vercel: bot username added, production rebuilt; landing links to `t.me/feedbackschool25bot`, live frontend calls the Railway API, API answers 401 (not a CORS error) to the Vercel origin.
- Not done: real-person smoke test (owner).

### 2026-12-10 · Railway unfrozen, work committed
- Owner: "I paid for railway, now work on it. commit the changes and git push them to main branch." Rule 11 (Railway freeze) lifted; Phase 7 started.
- Before commit: full check list green (types build, backend tsc + lint + Jest 45/45, frontend tsc + lint + build). No secrets in the commit (`.env` files are ignored; `.env.example` holds placeholders only).

### 2026-12-03 · Fix: "destroy is not a function" when switching pages
- Cause: `useEffect(() => mainRef.current?.scrollTo(...), [pathname])` in `app/dashboard/layout.tsx`. New Chrome (156) makes `scrollTo()` return a Promise, so the effect returned it and React tried to call it as the cleanup on the next page change.
- Fix: effect bodies always use braces and return nothing or a function. Same change in `conversation-list.tsx` and `mobile-nav.tsx` (harmless there, but the same pattern). Rule added to `04-code-standards.md`.
- Verified: 5 tab switches in the preview with no error; `tsc` and lint clean.

### 2026-12-03 · Installable app (PWA) and phone-first panel
- **PWA**: `app/manifest.ts` (name "Maktab yordam xizmati", start `/dashboard`, standalone, shortcuts to "Javob kutayotganlar" and "Barcha murojaatlar"), icons in `public/icons/` + `app/icon.svg` + `app/apple-icon.png` (source: `scripts/make-icons.mjs`), Apple web-app meta, theme colour follows the in-app theme toggle.
- **Service worker** `public/sw.js` (registered in production only, `lib/pwa.ts`): hashed `/_next/static` and icons cache-first; pages network-first with the last copy as fallback; `public/offline.html` (no app scripts, so it always renders) when nothing is cached. Never touches the API origin, so no student text is stored on the phone. Chat pages are not cached. Bump `VERSION` in `sw.js` to drop old caches. `/sw.js` is served `no-cache` (`next.config.js`).
- **Install**: `InstallCard` on the dashboard home (dismissable), in the "Ko‘proq" sheet and in Sozlamalar. Android/desktop Chrome: one-tap install (prompt caught early by an inline head script). iPhone Safari: two-step instructions (Ulashish → Bosh ekranga).
- **Phone shell**: bottom tab bar Asosiy · Kutmoqda · Murojaatlar · O‘quvchilar · Ko‘proq (pill on the active tab, waiting-count badge); the hamburger drawer is gone, "Ko‘proq" opens a drag-to-close bottom sheet (Javob berilganlar, Statistika, Sozlamalar, dark mode switch, install, role switch, sign-out). Top bar shows role + live/offline state. Safe-area insets everywhere (notch, home bar, landscape).
- **App feel**: pull-to-refresh on every list page (`components/pull-to-refresh.tsx`), offline bar, waiting count on the home-screen icon (Badging API), light haptic tick on Android, scroll-to-top on page change, no rubber-band on the installed window.
- **Chat on phones**: full screen (top bar hidden), one-line header with status, actions in a ⋮ menu; composer is a rounded auto-growing box (1–6 lines) with a round send button; the counter appears only near the 4000 limit; keyboard keeps the composer visible (`interactive-widget=resizes-content` on Android, `--app-h` from visualViewport on iPhone).
- **Lists**: case rows are two tight lines on phones (time on the right, status badge only when not waiting); filters = search, topic + order side by side, status as one-tap chips; stat cards two per row; card headers drop icon/description on phones so titles never wrap.
- **Landing**: full-width stacked hero buttons on phones, "Kirish" label on the staff button, brand on one line.
- **Verified**: frontend tsc + lint clean, production build OK; at 375 px (light/dark) and 1280 px on fake data, no horizontal overflow; production server: service worker active, caches only same-origin files, uncached page offline shows the offline screen, cached `/dashboard` opens offline. **Not verified**: install on a real iPhone/Android, iOS keyboard behaviour, pull-to-refresh on a real touch screen.

### 2026-12-03 · Unified bot, new copy, design refresh
- **Bot**: `StaffBotController` and `StudentBotController` replaced by one `SchoolBot` (`apps/backend/src/telegram/bot/`). Every update resolves the sender once (`UsersService.findByTelegramId`, cached); active STAFF/ADMIN go to `StaffFlow`, everyone else to `StudentFlow`. One session per user (`bot:<id>`), one webhook path `/api/telegram/bot` (old `/student` path still accepted, `/staff` answers 200 and does nothing).
- **Config**: `BOT_TOKEN` is the one token; falls back to `STUDENT_BOT_TOKEN` so existing envs keep working. `STAFF_BOT_TOKEN` is ignored.
- **Copy**: all bot strings moved into `telegram/bot/texts.ts`. Step counters ("1/3"), plain verbs, one instruction per screen, role names instead of "Mutaxassis".
- **Student reply UX**: when staff replies, the student's notification contains the reply text itself, signed with the role (e.g. "🧠 Psixolog"), plus buttons "✍️ Javob yozish" and "📜 Butun suhbat". Unread staff replies are marked `readAt` once delivered, so a burst of replies arrives as one notification.
- **Staff onboarding**: `/id` works for anyone; admin adds the person in Dashboard → Sozlamalar with that ID. If the person had already used the bot as a student, their account is upgraded to staff instead of failing with "already exists".
- **Design**: "Daftar" design system — notebook paper, fountain-pen ink, chalk-yellow for waiting; typeface Onest (self-hosted via `next/font`). Public landing page at `/`. Dashboard home leads with the waiting queue and how long each student has waited. Chat uses day separators and role-signed bubbles.
- **Fixes found on the way**: dates showed as "M12 3 05:50" (browsers' Uzbek locale has no month names) → spelled-out months on web and bot ("3-dekabr, 14:05"); `/login` overflowed by 25 px on 375 px phones (pre-existing); case rows were cramped on laptops → two-line rows; card actions wrapped on phones.
- **Migration** `20261203000000_mark_delivered_staff_replies`: data-only, marks old staff replies as delivered so they are not re-sent.
- **Verified**: backend `tsc` + eslint clean, Jest 45/45 (new tests: routing by role, disabled staff, reply-in-notification, 4096-char limit, claim/release on failure, retired `/staff` webhook path). Frontend `tsc` + `next lint` clean, `next build` OK (landing `/` is static, 96 kB first load). Visual check against a mock API with fake data at 375 px and desktop, light and dark: no horizontal overflow, no text under 13 px except count badges.
- **Not verified**: the bot against real Telegram (Phase 6). Real token + real DB were deliberately not used.
- **Docs**: 14 older context files moved to `context/archive/` (kept for history, no longer authoritative). These six files replace them. Root `CLAUDE.md` points every session here.

### 2026-11-20 · Overhaul (before this plan)
See `context/archive/PLAN-2026-11-overhaul.md`: shared bot base, notification outbox, slim indexes migration, UI kit, bug fixes B1–B12 and P1–P8.

## Open questions for the owner
1. Test bot token + test database for Phase 6 (the local `.env` points at the real bot and real DB, so it is not started automatically).
2. Should the student's lock-screen preview show the reply text? Currently yes (owner asked for the easiest possible reading). Switch off by setting `INCLUDE_REPLY_IN_NOTIFICATION = false` in `apps/backend/src/notifications/notifications.service.ts`.
3. ~~Dashboard role login is passwordless~~ Resolved 2026-12-11: the role picker is removed (owner: "Yes, fix them").
