# 02 · Architecture

## System at a glance

```
 Student ─┐
 Parent  ─┤                                        ┌─► Dashboard (Next.js, Vercel)
 Teacher ─┼─► ONE Telegram bot ─► NestJS API ◄─────┤      TanStack Query + SSE
 Director ┘   (grammY, SchoolBot)   │   ▲          └── staff: Panel in bot or email
                                    ▼   │
                       PostgreSQL (Prisma) ── in-memory tag cache (30–60 s)
        users · conversations · messages · notification_jobs (outbox) · bot_sessions · audit_logs
```

- **One backend process** hosts the REST API, the SSE stream, the notification outbox worker and the bot.
- **One bot.** Who you are decides what you see:
  - `users.role = STAFF | ADMIN` and `isActive` → **StaffFlow** (cases for your role, reply, mark answered, close).
  - anyone else → **StudentFlow** (write to a role, see my conversations, reply). This covers students, parents and teachers who are not staff: all have `role = STUDENT`, and `users.kind` (`STUDENT | PARENT | TEACHER`) says who they are.
  - staff in **parent mode** → StudentFlow too (`session.asParent`, set by "👨‍👩‍👧 Ota-ona sifatida yozish" or any `student:*` button; cleared by "⬅️ Xodim paneliga" or `/start`; see `SchoolBot.chooseMode`). Their kind is always PARENT, the profile sits on their own `users` row, and their own role is not offered as a recipient. Staff and admins are excluded from cases they wrote (`studentId = self`) in `conversationScope`, `assertConversationAccess` and staff notifications.
- The bot and the dashboard never talk to each other; both call the same services.
- Only private chats are handled. The bot is in the teachers' group only to check membership; group updates are dropped.

## Backend layout (`apps/backend/src`)

| Folder | Responsibility |
|---|---|
| `telegram/bot/school.bot.ts` | Builds the bot: session middleware → identity middleware → `bot.filter(isStaff)` → StaffFlow, else StudentFlow. |
| `telegram/bot/student.flow.ts` | Student screens and state machine. |
| `telegram/bot/staff.flow.ts` | Staff screens and state machine. |
| `telegram/bot/texts.ts` | **Every** user-facing bot string and label. No literal Uzbek text elsewhere in the bot. |
| `telegram/bot/kit.ts` | Shared plumbing: session map, `render` (single active message, edit in place), `button` routing, pagers, HTML escaping. |
| `telegram/utils/session-middleware.ts` | Per-user serialised session, persisted to `bot_sessions` only when it changed. |
| `telegram/telegram.service.ts` | Starts the bot (polling or webhook), registers the notifiers, error handling. |
| `notifications/` | Transactional outbox: jobs are written in the same DB transaction as the message, then drained and sent. |
| `conversations/`, `messages/` | Domain services shared by bot and dashboard. Access checks live here (`common/conversation-access.ts`). |
| `users/` | Identity lookup by Telegram ID (cached), staff management, bot session storage. |

## Key flows

**Who is writing (asked once)**
Before a new message or a reply, `StudentFlow.requireProfile` calls `missingStep(user)` (`telegram/bot/student-profile.ts`). No kind yet → "Siz kimsiz?" with three buttons (`AWAITING_KIND`, callback `student:kind:<KIND>`). Then each kind answers its own questions: student name + class, parent name + child name (`users.childName`) + child's class (`users.className`), teacher name only (states `AWAITING_NAME`, `AWAITING_CHILD_NAME`, `AWAITING_CLASS`; `session.afterProfile` remembers whether to continue to the recipients or to the reply). Someone with a class but no kind counts as a student (`kindOf`). If `TEACHERS_CHAT_ID` is set and the person is a member of that Telegram group (`telegram/bot/teacher-group.ts`, `getChatMember`, cached 10 min), they are saved as TEACHER before the question and asked only the name. Input is cleaned by the same file (class normalised to `7-B`, grades 1–11). `UsersService.updateStudentProfile` saves it, refreshes the identity cache and invalidates the `conversations` cache tag. Help screen: "✏️ Ma’lumotlarimni o‘zgartirish" (starts from the kind question). Staff see `describePerson`; the panel uses `personDetail` / `personBadge` in `lib/labels.ts`. Panel search matches case number, name, child's name and class.

**Student writes (new conversation)**
`Yangi xabar` → (name/class if missing) → choose role (1/3) → choose topic (2/3) → type message (3/3) → bot confirms instantly while the DB write runs in parallel → `createConversation` inserts conversation + message + one STAFF notification job per member of that role (admins if the role has nobody) in one transaction → outbox sends "🔔 Yangi murojaat" to each staff member's private chat.

**Staff replies (bot or dashboard)**
`addMessage` → status `ANSWERED` + message + STUDENT job, one transaction → outbox loads every unread staff message of that conversation, sends **one** notification containing the text(s), signed with the role name, then sets `readAt` on them.

**Dashboard inside the bot (Telegram Mini App)**
Active staff get a per-chat menu button "Panel" (`telegram/bot/panel-button.ts`, `setChatMenuButton` with their `chat_id`, so students never see it). It is applied on every bot start to all staff chats, re-applied on staff `/start`, and reset to default when a disabled staff member writes. It opens `DASHBOARD_URL/tg`; that page reads Telegram's signed `tgWebAppData` from the URL fragment and posts it to `POST /api/auth/telegram`, which checks the HMAC with the bot token (`auth/telegram-init-data.ts`, max age 1 h) and issues the normal JWT for the active STAFF/ADMIN account with that Telegram ID. No Telegram JS SDK is loaded.

**Identity**
`findByTelegramId` is cached 60 s (also caches "not found" for 30 s). Cache entries are cleared when a student account is created, a staff member is added/enabled/disabled, or an admin is synced.

## Telegram transport
- `TELEGRAM_MODE=polling` for local development (default). `webhook` for production: `POST /api/telegram/bot` with secret header.
- `allowed_updates: message, callback_query`. `@grammyjs/auto-retry` handles 429/5xx.
- Errors: 403 (user blocked bot) is dropped, harmless 400s ("message is not modified", "query is too old") ignored.

## Environment
| Variable | Use |
|---|---|
| `BOT_TOKEN` | The single bot. Falls back to `STUDENT_BOT_TOKEN`. |
| `TEACHERS_CHAT_ID` | Teachers' Telegram group id (`-100…`); the bot must be a member. Members skip "Siz kimsiz?" and become TEACHER. Unset = off. |
| `DASHBOARD_URL` | HTTPS dashboard address for the staff "Panel" button (Mini App). Unset or non-HTTPS = button off. |
| `ADMIN_TELEGRAM_IDS` | Comma-separated IDs synced as ADMIN on start. |
| `TELEGRAM_MODE`, `TELEGRAM_WEBHOOK_URL`, `TELEGRAM_WEBHOOK_SECRET` | Transport. |
| `DATABASE_URL`, `DIRECT_URL` | Postgres (pooler / direct for migrations). |
| `JWT_SECRET` | Dashboard auth (JWT, 24 h). |
| `CORS_ORIGIN` | Extra browser origins allowed to call the API with the staff session, comma-separated, exact. The `DASHBOARD_URL` origin is always allowed; localhost only outside production (`common/allowed-origins.ts`). Never a wildcard. |
| `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_BOT_USERNAME` | Frontend. |

## Hosting
- Backend: Railway (Docker). Service config lives in `.railway/railway.ts` (Railway IaC, variables unmanaged): Dockerfile build, healthcheck `/api/health` (120 s), restart `ON_FAILURE` × 5, start = Dockerfile `CMD`. `railway.json` holds the same settings and stays until `railway config apply` has run (see Phase 7); Railway stops reading it on 2027-01-01. Plan active since 2026-12-10; deploy steps in Phase 7 of `01-plan-and-progress.md`.
- Frontend: Vercel, root `apps/frontend`.

## Scaling assumptions
Single replica, one school (hundreds of students, < 20 staff). The cache, the per-user session lock and SSE fan-out are process-local. When a second replica is needed: Redis for cache/session/SSE, outbox drain as a separate worker.
