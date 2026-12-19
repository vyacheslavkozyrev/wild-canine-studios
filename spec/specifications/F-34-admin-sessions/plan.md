# Implementation Plan — Admin Sessions (F-34)

Each task is **one implement → review → test → commit cycle** and produces exactly one commit. Rules for tasks:

- **Small:** about 50–200 changed lines, one clear purpose.
- **Green:** the repository builds and all tests pass after the task.
- **Tests travel with the code:** in the same task.
- **Ordered:** a task never depends on a later task.
- **Traceable:** each task names the acceptance criteria it covers.

## Tasks

- [x] T001 [Docs] Record the F-34 decisions before code depends on them: `architecture.md` §2 and §6 (the Sessions page is one read-only function, `readSessions`, and no stored field; a session is an `awaiting_deposit` or `confirmed` booking with an agreed time; one month at a time in America/Chicago, `?month=YYYY-MM`; names only) — `spec/documents/architecture.md` — covers AC-021 (rule), D1 to D7
- [x] T002 [Core] Sessions: `isSession` (status `awaiting_deposit` or `confirmed`, agreed time present; every other status and a missing time out), `sessionMonth(value, now)` (`YYYY-MM` between 2020-01 and 2099-12, anything else the current Chicago month), `neighbourMonths(month)` (December to January moves the year), `sessionsOfMonth(bookings, month)` (Chicago month bounds, first moment in and the minute after the last out, across a daylight-saving change) and `groupByStudioDay` (days in order, sessions of a day by time, a 23:30 Chicago session on its own day, no empty days); exported from the index — `source/packages/core/src/sessions.ts`, `source/packages/core/src/index.ts`, `source/packages/core/test/sessions.test.ts` — covers AC-001, AC-002, AC-003, AC-004, AC-005, AC-006, AC-007, AC-012, AC-013, AC-014
- [x] T003 [Server] `readSessions({ repositories, isAdmin, month, now })`: refuses a non-admin caller (`forbidden`); reads the bookings repository once; picks and groups with `core`; each row holds the booking id, client name, pet names, service name (`terms.name.en`), agreed time and status, never an email, address, signature, release choice or token; a failing read returns `{ ok: false, error: code }`; writes nothing; logs the code only; exported from the index — `source/packages/server/src/sessions/read.ts`, `source/packages/server/src/index.ts`, `source/packages/server/test/sessions-read.test.ts` — covers AC-009, AC-021, AC-022
- [x] T004 [Web] Texts and building blocks (screens 01, 02, 03, 04): the Sessions texts in `admin.en.json` (title, subtitle with "Times are Chicago time.", month links, Today, empty and error notices, state tags, button labels, accessible names with the client); the month bar (Previous, Next, Today only when not the current month, the month and year as the heading), the day heading, the session row (time, client, pets, service, state tag as text, Request link, Photos button; stacked with 44 px buttons below 1024 px) and the error and empty notices, in CSS Modules with tokens only — `source/apps/web/messages/admin.en.json`, `source/apps/web/components/admin/sessions/month-bar.tsx`, `source/apps/web/components/admin/sessions/session-row.tsx`, `source/apps/web/components/admin/sessions/sessions.module.css`, `source/apps/web/test/admin-sessions-parts.test.tsx` — covers AC-008, AC-009, AC-010, AC-011, AC-014, AC-015, AC-016, AC-022, AC-023
- [x] T005 [Web] The page (screens 01 to 04): `/admin/sessions` reads `?month`, calls `readSessions` through `storedSessions(isAdmin, month, now)` with the clock passed in, shows the days or the empty notice or the error notice with the page's own address as "Try again"; behind `requireAdminPage`; the section is marked `built: true` so the not-available page is no longer served for it; a test that the Photos page keeps Sessions highlighted and its back link returns to Sessions, and that the dashboard's Sessions links open the page — `source/apps/web/app/admin/(frame)/sessions/page.tsx`, `source/apps/web/components/admin/sessions/sessions-page.tsx`, `source/apps/web/site/content.ts`, `source/apps/web/admin/sections.ts`, `source/apps/web/test/admin-sessions.test.tsx`, `source/apps/web/test/admin-dashboard.test.tsx` — covers AC-012, AC-013, AC-017, AC-019, AC-020, AC-021, AC-022
- [x] T006 [Web] The Photos link of the request page becomes an outlined button with the same destination, shown wherever the link is shown today, still a link for a screen reader (screen 05) — `source/apps/web/components/admin/bookings/request-page.tsx`, `source/apps/web/components/admin/bookings/bookings.module.css`, `source/apps/web/test/admin-bookings.test.tsx` — covers AC-018
- [ ] T007 [Docs] The manual checklist (AC-024: phone and laptop, the rows against the Requests page for the same bookings, with a local walkthrough: approve a booking, see it as "Deposit not paid", pay the deposit with Stripe test mode, see "Confirmed", open Photos) and the `CLAUDE.md` note for the Sessions page — `spec/specifications/F-34-admin-sessions/checklist.md`, `CLAUDE.md` — covers AC-024

## Rationale

Inner layers first: the pure rules in `core` (T002), then the one read function in `server` (T003), then the interface (T004 to T006), then the documents (T007). The architecture note comes first (T001), as in F-23, so no code depends on an unrecorded decision. No repository changes: the bookings repository already lists every booking, and the page needs one read per request. The page and the building blocks are split (T004, T005) to keep each task near 200 lines; the Photos button (T006) is independent of the page and sits after it so the page can be checked by hand first. Prerequisites F-16, F-17 and F-23 are complete; the size-guard waiver of F-23 does not apply here, so each task stays under 400 changed lines. The architecture constraints: `web → server → core`; the page calls the read function, never a repository (decision 30); the clock and the month are passed in; the admin area is English only (decision 31).

## Layer Tags

| Tag | Scope |
|-----|-------|
| `[Build]` | Project setup, manifests, scripts |
| `[Docs]` | Documentation changes required by the feature |
| `[Core]` | `source/packages/core` |
| `[Server]` | `source/packages/server` |
| `[Web]` | `source/apps/web` |

Add layer tags matching the modules in `architecture.md` §1.
