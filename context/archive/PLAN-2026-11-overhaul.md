# FeedbackSchool — Overhaul Plan & Progress Log

Living document. Updated as work proceeds. Legend: ✅ done · 🔄 in progress · ⏳ next · 💡 later / needs owner decision.

## 1. System design snapshot

```
 Student (Telegram) ──► Student Bot ─┐                         ┌─► Staff Bot ──► Staff (Telegram)
                                     ├─► NestJS API (one box) ─┤
 Staff (browser) ──► Next.js dash ──┘     │  in-memory cache    └─► SSE stream ──► Dashboard
                                          ▼
                                   PostgreSQL (Prisma)
                     conversations · messages · notification_jobs (outbox) · bot_sessions
```

- **Write path:** message/conversation insert + outbox job in one transaction → `triggerDrain()` → Telegram push.
- **Read path:** tag-invalidated in-memory cache (30–60 s TTL) in front of Prisma; dashboard uses TanStack Query + SSE invalidation.
- **Assumptions:** one backend replica (in-memory cache + per-user update lock are process-local), a single school (hundreds of students, < 10 staff), Postgres on Railway/Neon.
- **Revisit when it grows:** with more than one replica, move the cache, session lock and SSE fan-out to Redis; move the outbox drain to a separate worker.

## 2. Findings (audit)

### Logic bugs
| # | Where | Problem |
|---|-------|---------|
| B1 | bots `conversationDetail` / `caseDetail` keyboards | Page 1 = newest messages, but "◀️ Oldingi" (previous) went to *newer* page — arrows reversed |
| B2 | `session-middleware.ts` + bot controllers | Every user's session stayed in the controller `sessions` Map forever → unbounded memory growth; a second duplicate cache held the same data |
| B3 | `InMemoryCacheService.invalidateTags` | Deleted keys from the store but left them in other tags' index sets → slow memory leak |
| B4 | `lib/sse.ts` | 300 ms debounce kept only the *first* event type and dropped the rest (stats not refreshed after a message) |
| B5 | Staff bot `staff:home`, closed-case reply | Tried `editMessageText` with a *reply* keyboard → Telegram 400 every time, then a second request |
| B6 | Student bot bad/foreign case id | `findOne` threw NotFound inside handler → user got no reply at all |
| B7 | Student bot idle text | Free text outside a flow was silently ignored |
| B8 | `conversation-list.tsx` | Changing sort didn't reset page; list default sorted by creation rather than activity |
| B9 | `layout.tsx` viewport | `userScalable:false, maximumScale:1` blocks pinch-zoom (accessibility failure) |
| B10 | Staff auth cache | 15-min cache meant a disabled staff member kept bot access for up to 15 min; map never pruned |
| B11 | Markdown parse mode with user text | Legacy Markdown + manual escaping and chunk splitting could break entities → message send fails |

### Performance / storage
| # | Where | Problem |
|---|-------|---------|
| P1 | `bot_sessions` table | Expired rows never deleted → grows forever |
| P2 | `notification_jobs` | Jobs that exhausted 12 attempts stay forever |
| P3 | Schema | 6 redundant indexes (covered by composite indexes) slow every write and waste disk |
| P4 | `getCalendarDates` | `TO_CHAR(createdAt)` filter → full table scan; replaced by a range predicate |
| P5 | Statistics | Extra `staffRole` query on every request even when unused |
| P6 | `addMessage` tx | 3 writes in the tx where 2 suffice (extra round trip per message) |
| P7 | Bot replies | Bot waited for DB write before replying (optimistic reply was sequential) — now parallel |
| P8 | Notification drain | Processed 10 jobs then idled 20 s; sequential DB lookups per job |

### UI
- Text sizes 9–12 px everywhere, `max-w-7xl` content leaving big empty gutters on large screens, tiny 28–32 px controls.
- Duplicate card/button/pagination markup copy-pasted across 8 pages.

## 3. Design direction

Inspired by **Linear / Vercel / Stripe dashboards**: neutral zinc surfaces, one indigo accent, strong text contrast (WCAG AA+), generous but *proportional* sizing.

- Type scale: 15–16 px body, 18 px card titles, 28–36 px page titles, 32–44 px KPI numbers.
- Controls ≥ 44 px tall (touch target), 12–16 px radius.
- Fluid content width: up to 1600 px, multi-column on xl / 2xl, so large screens are filled instead of mostly empty.
- Mobile: bottom tab bar, full-screen chat, single-column stacks.
- Shared primitives in `components/ui.tsx` (Card, PageHeader, Button, Stat, Pagination, EmptyState, Spinner) to remove duplication.

## 4. Progress log

- ✅ Audit of backend, bots, frontend (this file)
- ✅ Backend fixes B1–B7, B10, B11, P1–P8
  - Both bots now share `telegram/utils/bot-base.ts` (session, single-message render, HTML-safe text, pagination rows, button routing). Keyboards folded in; `keyboards/` deleted.
  - `@grammyjs/auto-retry` wired (was installed but unused) → 429/5xx retried instead of dropped; webhook `onTimeout: 'return'` so Telegram never re-sends slow updates.
  - Bot replies are sent **in parallel** with the DB write (✅ appears instantly).
  - `PrismaService.transact()` replaces two copy-pasted retry loops; role sync is one batched transaction.
  - Notification outbox: drains until empty (batches of 25), parallel lookups, single-query recipient resolution, hourly cleanup of expired `bot_sessions` + dead jobs.
  - Migration `20261120000000_slim_indexes`: drops 6 redundant indexes, adds `createdAt` indexes used by the calendar/date filter, one-off cleanup.
- ✅ Frontend redesign + B4, B8, B9 (+ B12: global `placeholderData` briefly showed the *previous* case's messages when opening another case — now only list pages keep previous data)
  - Tokens in `globals.css` (RGB vars, light + dark), Tailwind maps them; fluid root size 16→17→18→20 px at 1536/1920/2400 px.
  - `components/ui.tsx` kit: Button, Card, CardHeader, PageHeader, Page, Badge/StatusBadge/CategoryBadge, CaseId, Stat, Loading, EmptyState, Alert, Pagination. `lib/labels.ts` holds roles/status/category/date formatting once.
  - Every page rebuilt on the kit: content width up to 100rem with 4-column KPI rows and 2–3-column layouts on xl/2xl; chat gets a details side panel on 2xl; table-style case rows on laptops, stacked cards on phones; 44–48 px controls; body text ≥ 15 px.
- ✅ Dead code removed: 5 ad-hoc DB scripts, old keyboards, `badges.tsx`, unused `@grammyjs/transformer-throttler`, duplicate staff-auth cache, duplicate `/auth/me` and statistics queries.
- ✅ Verification: backend `tsc` + eslint clean, 35/35 Jest tests; frontend `tsc` + `next lint` clean, `next build` OK. Layout checked against a mock API at 375 / 640 / 1440 / 1920 px: no horizontal overflow, no text under 13 px, content fills 97% of width at 1920 px, no console errors.

## 4b. Next / not yet done
- ⏳ Apply the new migration on the real database (`prisma migrate deploy` runs automatically on the next Railway deploy).
- ⏳ Test the bots end-to-end against a **separate test bot token + test database**. The local `.env` points at real tokens in polling mode and a remote DB, so it was deliberately not started.
- 💡 Self-host the Inter font via `next/font` (currently system fonts with Inter if installed).

## 5. Owner decisions (not changed)
- 💡 **Passwordless role login**: anyone who opens the dashboard can pick "Direktor" and read every message for that role. This was a deliberate product choice (commit 9ea6685) so it was left in place, but it is the biggest security risk in the system. Suggest a PIN per role.
- 💡 `localize.cjs` / `localize-map.json` / `context/` docs: kept, since they're tooling and docs rather than runtime code.
