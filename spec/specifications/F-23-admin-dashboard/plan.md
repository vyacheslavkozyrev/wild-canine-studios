# Implementation Plan — Admin dashboard (F-23)

Each task is **one implement → review → test → commit cycle** and produces exactly one commit. Rules for tasks:

- **Small:** about 50–200 changed lines, one clear purpose.
- **Green:** the repository builds and all tests pass after the task.
- **Tests travel with the code:** in the same task.
- **Ordered:** a task never depends on a later task.
- **Traceable:** each task names the acceptance criteria it covers.

## Tasks

- [x] T001 [Docs] Record the F-23 decisions before code depends on them: `architecture.md` §2 and §6 (the dashboard is one read-only function, no stored field; the new list-all reads of payments, orders, releases, signature requests, referral shares and payouts; fixed windows 3, 14, 30 days and 10 rows) — `spec/documents/architecture.md` — covers D1
- [x] T002 [Core] Booking panels: `bookingStateCounts` (all 11 states, zeros included, sum equals the number of bookings), `requestsToAnswer` (requested, oldest first), `upcomingSessions` (confirmed, agreed time in the next 14 days, Chicago, soonest first), `limitRows(list, 10)` giving the rows and the "and N more" count — `source/packages/core/src/dashboard-bookings.ts`, `source/packages/core/test/dashboard-bookings.test.ts` — covers AC-001, AC-002, AC-004, AC-005, AC-009, AC-038
- [x] T003 [Core] Missing signatures: `missingSignatures(bookings, releases)` from `releaseStatus` for approved, not yet shot bookings (awaiting deposit, confirmed), soonest session first, with the count per booking; the view holds no email, signature or choice — `source/packages/core/src/dashboard-signatures.ts`, `source/packages/core/test/dashboard-signatures.test.ts` — covers AC-006, AC-007, AC-008, AC-009
- [x] T004 [Core] Delivery panels: `photosToDeliver` (confirmed and in editing, by stored due date, `overdue` and `dueSoon` by Chicago calendar day across a daylight-saving change) and `waitingForClient` (open gallery, not delivered; `selecting` or `awaiting_payment`; days since publishing) — `source/packages/core/src/dashboard-delivery.ts`, `source/packages/core/test/dashboard-delivery.test.ts` — covers AC-010, AC-011, AC-012, AC-013, AC-014, AC-038
- [x] T005 [Core] Money panels: `paymentTotals(payments, now)` (succeeded payments only, per kind, current Chicago month and last 30 days, refunds, net, the `needsRefund` list; amounts as recorded) and `referralOwed(shares, payouts, referrers)` (owed per referrer, positive balances largest first, total) — `source/packages/core/src/dashboard-money.ts`, `source/packages/core/test/dashboard-money.test.ts` — covers AC-016, AC-017, AC-018, AC-019, AC-020, AC-021, AC-022, AC-023, AC-038
- [x] T006 [Core] Gallery deadlines: `galleriesClosing` (open, effective close time within 30 days, end of day inclusive), `photosBeingDeleted` (photos still stored, delete-after within 30 days), and the reminder status per row (sent, failed, not yet due) — `source/packages/core/src/dashboard-galleries.ts`, `source/packages/core/test/dashboard-galleries.test.ts` — covers AC-026, AC-027, AC-028, AC-029, AC-030, AC-038
- [x] T007 [Server] List-all reads for payments and orders (`list()`), in-memory implementations and the shared contract tests — `source/packages/server/src/repositories/types.ts`, `source/packages/server/src/repositories/memory.ts`, `source/packages/server/test/repositories/payments-orders-list.contract.ts` — covers AC-033
- [x] T008 [Server] List-all reads for releases, referral shares and payouts, in-memory and contract tests — `source/packages/server/src/repositories/types.ts`, `source/packages/server/src/repositories/memory.ts`, `source/packages/server/test/contracts/release-repositories.ts`, `source/packages/server/test/contracts/document-repositories.ts` — covers AC-033
- [x] T009 [Server] The Cosmos implementations of the new list-all reads (one query each, in the `bookings` and `referrers` containers) and their contract tests against the emulator (`npm run test:cosmos`) — `source/packages/server/src/repositories/cosmos/`, `source/packages/server/test/cosmos/` — covers AC-033 — done in T007 and T008 (the interface change required the Cosmos code there); this task is the emulator contract run: 124 passed on 2026-12-18
- [x] T010 [Server] `readDashboard(now)`: refuses a non-admin caller; reads each repository once; builds every panel with `core`; a failing panel becomes `{ error: code }` and the others still return; writes nothing; logs counts and codes only; no email, signature, choice, token or address in the result — `source/packages/server/src/dashboard/read.ts`, `source/packages/server/test/dashboard-read.test.ts` — covers AC-024, AC-025, AC-031, AC-032, AC-033, AC-034, AC-035, AC-038
- [x] T011 [Web] Texts and building blocks (screens 01 and 04): all dashboard texts in `admin.en.json`; the panel shell (title, count, sub-line, link, empty message, error notice with "Try again"), the row with its status tag as text and the client name as the link, the "and N more" line; CSS Modules from tokens — `source/apps/web/messages/admin.en.json`, `source/apps/web/components/admin/dashboard/panel.tsx`, `panel.module.css`, `source/apps/web/test/admin-dashboard-panel.test.tsx` — covers AC-034, AC-037
- [x] T012 [Web] The panels (screens 01, 02, 03): bookings by state with links, requests, upcoming sessions, missing signatures, photos to deliver, waiting for the client, payments table with the refund notice, referral shares, reviews waiting, galleries closing, photos being deleted; each row links to its booking or Photos page — `source/apps/web/components/admin/dashboard/panels.tsx`, `payments-panel.tsx`, `source/apps/web/test/admin-dashboard-panels.test.tsx` — covers AC-001, AC-002, AC-003, AC-004, AC-005, AC-006, AC-007, AC-009, AC-010, AC-013, AC-015, AC-016, AC-020, AC-021, AC-022, AC-023, AC-024, AC-026, AC-027, AC-029, AC-030, AC-035
- [x] T013 [Web] The page: greeting kept, `readDashboard(now)` called from the page with the clock passed in, the panels in the grid (one column below 1024 px, touch targets 44 px), the compact "Go to" link row replacing the section cards (same addresses), the sign-in redirect kept; remove the card styles and the old shortcut texts that nothing uses — `source/apps/web/app/admin/(frame)/page.tsx`, `source/apps/web/components/admin/dashboard/dashboard.tsx`, `dashboard.module.css`, `source/apps/web/test/admin-dashboard.test.tsx` — covers AC-031, AC-036, AC-037, AC-039
- [x] T014 [Docs] The manual checklist (AC-039: phone and laptop layout, figures against the Requests, Sessions, Referrals, Reviews pages and Stripe test mode, with a local walkthrough) and the `CLAUDE.md` note for the dashboard; `features.md` is marked complete at the end of the pipeline — `spec/specifications/F-23-admin-dashboard/checklist.md`, `CLAUDE.md`, `spec/documents/features.md` — covers AC-039

## Rationale

The order follows `architecture.md` §1: `core` first (T002 to T006), pure functions that take the current time as an argument, one file per panel family so each task is small and testable with fixed inputs. Then `server`: the dashboard must read every payment, order, release, signature request, referral share and payout in one query each (AC-033), and the repositories today only list per booking or per referrer, so T007 to T009 add list-all reads (in memory first with contract tests, then Cosmos, as in F-22) before `readDashboard` (T010) composes them; the page may call only `readDashboard`, never a repository (decision 30). The web part comes last: shell and texts (T011), the panels (T012), the page and the link row (T013), so the old card grid stays working until T013 replaces it. No new library, no stored field and no write; `reviewsWaitingCount` of F-22 is reused. The thresholds (3, 14, 30 days, 10 rows) are constants of `core`.

Prerequisites: F-16, F-19 and F-22 are complete; nothing is unmet. T009 needs the Cosmos emulator for its contract tests, like earlier features; `task-check.sh` does not.

## Layer Tags

| Tag | Scope |
|-----|-------|
| `[Build]` | Project setup, manifests, scripts |
| `[Docs]` | Documentation changes required by the feature |
| `[Core]` | `source/packages/core` |
| `[Server]` | `source/packages/server` |
| `[Web]` | `source/apps/web` |

