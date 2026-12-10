# 05 · Performance and optimisation

Speed is a feature here: a student who taps a button and waits two seconds assumes it broke. Budgets below are hard limits; a change that breaks one is not done.

## Budgets
| Path | Budget |
|---|---|
| Bot: tap → screen updated | < 300 ms perceived (callback acknowledged at once, then one `editMessageText`) |
| Bot: send message → "✅ Yuborildi" | shown before the DB write finishes (parallel) |
| Staff reply → student notification | < 2 s (outbox drained immediately after the transaction) |
| API p95 (cached reads) | < 50 ms; uncached list/detail < 200 ms |
| Dashboard first load (JS) | < 150 kB gzipped per route |
| Dashboard navigation | instant from cache, background refresh |

## Techniques in use (keep them)
- **Bot**: one active message per chat, edited in place; parallel save + confirm; identity cache (60 s positive, 30 s negative); session written to DB only when it changed; per-user update serialisation (no races, no global lock); `auto-retry` for 429.
- **Outbox**: drain triggered right after commit, batches of 25 with `FOR UPDATE SKIP LOCKED`, parallel delivery, exponential back-off, hourly cleanup of expired sessions and dead jobs.
- **DB**: composite indexes matching every list query (`recipientRoleId, status, lastMessageAt DESC`, `studentId, lastMessageAt DESC`, `conversationId, createdAt, id`); `select` only used columns; counts in parallel with data; range predicates instead of functions on indexed columns.
- **Cache**: tag-invalidated in-memory cache for lists, stats and messages (30–60 s TTL).
- **PWA**: service worker serves hashed build files from cache (instant repeat opens); pages are network-first so code is never stale; registered after `load` so it never competes with first paint.
- **Frontend**: TanStack Query with SSE-driven invalidation (no polling); `keepPreviousData` only on list pages; self-hosted font with `display: swap`; lucide icons are tree-shaken; no chart library (SVG by hand).

## Rules
- Never `await` something the user does not need to see before replying.
- Never N+1: fetch related data in one query or `Promise.all`.
- Any new list query needs an index that matches its `where` + `orderBy`; check with `EXPLAIN` on realistic data.
- No new frontend dependency over 20 kB gzipped without writing down why here.
- Measure before optimising; record the numbers in the change log of `01-plan-and-progress.md`.
