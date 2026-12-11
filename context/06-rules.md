# 06 · Rules (non-negotiable)

Break one of these only with the owner's written OK, recorded in `01-plan-and-progress.md`.

## Product
1. **One bot.** Never re-introduce a separate staff bot. New staff features go into `StaffFlow`.
2. **Senders are named to staff.** Students, parents and teachers all write through the bot (owner, 2026-12-11); the bot asks who they are once. Students give name + class, parents their name + child's name + class, teachers their name.
   **Students are named to staff** (owner decision 2026-12-10: "make it not anonymous, I want the bot to be open"). Before a student's first message the bot asks their name and class; staff see "Aziza Karimova · 7-B". Since 2026-12-11 the name is taken from the person's Telegram profile (first + last name) instead of asked (owner: "take the names from Telegram's own profiles, you don't have to ask them"); the bot asks only when the profile has no usable name. Telegram username and phone are still never read, shown or stored. No text (bot, website, poster) may promise anonymity. Names also show on conversations created before this change (owner, same day). Names are self-declared, not checked against a class list.
3. **A student only ever sees their own conversations.** Any other ID gets the same "not found" reply as a missing one (no enumeration).
4. **A staff member only sees conversations sent to their role.** Admins see all. Neither ever sees a case they wrote themselves as a parent (owner, 2026-12-11).
5. Staff notifications contain the case number and topic only, never the student's message text or name (lock screens are visible to others in a staff room).
6. Student notifications may contain the staff reply text (owner decision, 2026-12-03). It goes only to that student's private chat.

## Security and privacy
7. Never log message content, Telegram update bodies, cookies, tokens or request bodies. Audit log metadata never contains content.
8. Never commit `.env`, tokens, or database URLs. Never paste them into chat, issues or external services.
9. All user text is HTML-escaped before it is sent with `parse_mode: HTML`.
10. Webhooks require `TELEGRAM_WEBHOOK_SECRET`; the endpoint ignores requests without it.
10b. The dashboard "Panel" menu button is set per staff chat only, never as the bot's global menu button. Telegram sign-in trusts only `initData` whose HMAC checks out against the bot token.
10c. Staff sign in only in ways that prove who they are: Telegram `initData` (Panel button), the bot's one-time link (sent only to the staff member's own Telegram chat; 5 minutes, single use), or email + password for an admin without Telegram. Staff using the bot are never asked for a password (owner, 2026-12-11). No role-picker or open login, ever (removed 2026-12-11).
10d. Cases are opened only by the person writing, through the bot. There is no HTTP endpoint that creates a case or writes as a student.
10e. The API trusts exact browser origins only (`DASHBOARD_URL`, `CORS_ORIGIN`); never a wildcard domain such as `*.vercel.app`.
10a. The service worker (`apps/frontend/public/sw.js`) never intercepts or caches API requests or chat pages: student text must not be stored on a staff phone.

## Operations
11. ~~Railway is frozen~~ Lifted 2026-12-10: the owner paid for the Railway plan. Deploys follow the Phase 7 checklist; production env values are set by the owner or read from Railway, never pasted into chat.
12. Do not run the bot in polling mode against the **real** token or touch the **real** database without the owner's explicit OK. That token and DB are live for real students.
13. Migrations are additive and backward compatible (old code must still run against the new schema during deploy).
14. Destructive data operations (deletes, wipes) need the owner's explicit OK each time.

## Process
15. Read `01-plan-and-progress.md` before starting. Work on the current phase only.
16. Keep the six context files true: if code changes what they describe, update them in the same change.
17. Run the full check list in `04-code-standards.md` before calling anything done; report failures honestly.
18. Ask the owner when a choice is theirs (money, privacy trade-offs, real users, deleting things). Otherwise choose the conventional option and write down why.
