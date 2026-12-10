# 04 · Code standards, principles and clean code

## Principles
1. **Simple beats clever.** The smallest change that solves the problem. No new abstraction until the third copy.
2. **One source of truth.** Labels in `lib/labels.ts` (web) and `telegram/bot/texts.ts` (bot); domain rules in services; types in `packages/types`.
3. **Services own the rules, transports stay thin.** Controllers, bot flows and pages call services; they never query Prisma directly or re-implement access checks.
4. **Fail loudly to developers, gently to users.** Log with context (never message content); show the user what to do next.
5. **Delete dead code.** Unused files, exports, dependencies and feature flags are removed, not commented out.

## TypeScript
- `strict` everywhere. No `any`; use `unknown` and narrow. No non-null `!` unless the line above proves it.
- Prefer `type`/`interface` from `@psychology/types` for anything that crosses backend ↔ frontend.
- Named exports. One responsibility per file; aim for files under ~250 lines, functions under ~40.
- Names say what, not how: `sendWaitingList`, not `handleData2`. Booleans read as questions: `isStaff`, `hasUnread`.
- Early returns over nested `if`. No `else` after `return`.

## Backend (NestJS + Prisma)
- Multi-write operations go through `PrismaService.transact()`; side effects (notifications) are outbox jobs inside the same transaction.
- Every query selects only the fields it uses (`select`), paginates (`take`), and hits an index (see `05-performance.md`).
- Cache with `InMemoryCacheService` + tags; invalidate by tag on every write that affects the cached data.
- Validation with `class-validator` DTOs; `whitelist + forbidNonWhitelisted` is global.
- Errors thrown are Nest HTTP exceptions with an Uzbek user message.

## Bot (grammY)
- One `SchoolBot`; flows register on `bot.filter(...)` composers. Callback data: `<flow>:<action>[:<id>[:<page>]]`, ≤ 64 bytes.
- Use `kit.render()` to show a screen (edits in place when a button was pressed, otherwise sends one new message and deletes the old one). Use `kit.button()` so every tap is acknowledged immediately.
- All user input is escaped with `escapeHtml` before it goes into an HTML message.
- Save-and-confirm in parallel: show "✅ Yuborildi" immediately, report failure afterwards.
- No strings inline — add them to `texts.ts`.

## Frontend (Next.js App Router)
- Client data through TanStack Query hooks in `lib/api.ts`; query keys: `['conversations', qs]`, `['conversation', id]`, `['messages', id, page]`, `['statistics']`.
- Use the components in `components/ui.tsx` and Tailwind tokens (`bg-surface`, `text-fg`, `text-muted`, `bg-accent`...). **Never** a raw hex colour or a raw Tailwind palette colour (`bg-blue-500`) in a page.
- Every interactive element: visible focus, ≥ 44 px target, accessible name.
- Every async view handles loading, error and empty states.
- `useEffect` bodies always use braces: `useEffect(() => { doThing(); }, [...])`, never `useEffect(() => doThing(), [...])`. Whatever an expression body returns becomes the cleanup, and browser APIs such as `scrollTo()` now return Promises ("destroy is not a function").

## Tests and checks (must pass before a change is "done")
```
pnpm --filter @psychology/types build
pnpm --filter @psychology/backend exec tsc --noEmit
pnpm --filter @psychology/backend lint
pnpm --filter @psychology/backend test
pnpm --filter @psychology/frontend exec tsc --noEmit
pnpm --filter @psychology/frontend lint
pnpm --filter @psychology/frontend build
```
Add or update a unit test whenever bot routing, access control or notification behaviour changes.

## Git
- Small commits, imperative subject (`feat(bot): …`, `fix(ui): …`). Never commit `.env` files or tokens.
- Commit only when the owner asks.
