# Progress — Booking approval and deposit (F-16)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-11 | Approved by the user: 42 criteria (40 auto, 2 device); decisions D1–D7 |
| UX       | ✅ Complete | 2026-12-11 | Approved by the user with Claude's recommendations: 18 screens; usability review (7 findings fixed) and visual review (7 findings fixed) |
| Plan     | ✅ Complete | 2026-12-11 | Approved by the user; 26 tasks |
| Build    | ✅ Complete | 2026-12-12 | 27 of 27 tasks committed (T027 from Amendment A2) |
| Verify   | ✅ Complete | 2026-12-12 | 40 auto criteria covered by tests; AC-041 and AC-042 confirmed by the user |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | Record decisions D1–D7 (architecture §1, §3, §5, decision 43) | 1 suggestion fixed | 6178 passed |
| T002 | Payment document and the booking's pay token and notes | 1 suggestion fixed | 239 files, 6202 passed |
| T003 | Deposit rules: checkout amount, payment classification, pay page state, cancellation note | no findings | 240 files, 6237 passed |
| T004 | Booking list filters and overdue deposit selection | 1 warning, 3 suggestions fixed | 241 files, 6258 passed |
| T005 | Payment repository, in memory and Cosmos DB | 1 warning fixed | 241 files, 6275 passed |
| T006 | Stripe payment gateway port, fake and SDK adapter | 1 suggestion fixed | 242 files, 6298 passed |
| T007 | Email texts: decline message, refund and kept-deposit wording | 1 suggestion deferred | 242 files, 6305 passed |
| T008 | Admin reads: list filter, deadline and overdue mark, payments and allowed actions | no findings | 242 files, 6313 passed |
| T009 | approveBooking: agreed time, deadline, pay token and the approval email | 1 warning fixed | 243 files, 6328 passed |
| T010 | declineBooking and resendPayLink | 2 warnings fixed | 244 files, 6349 passed |
| T011 | Pay page functions: read the page state and start the deposit Checkout | 1 warning fixed | 245 files, 6374 passed |
| T012 | Stripe webhook, deposit part: confirm, late refund, mismatch, idempotency | 1 warning fixed | 246 files, 6399 passed |
| T013 | Stripe webhook, refund part: finish the pending refund once | 1 warning, 2 suggestions fixed | 247 files, 6414 passed |
| T014 | cancelByClient and cancelByStudio with refund before state change | 1 blocker, 1 warning, 1 suggestion fixed | 248 files, 6433 passed |
| T015 | expireOverdueDeposits with a retry of slots left held | 1 warning fixed (slot retry) | 249 files, 6442 passed |
| T016 | Hourly expire-deposits timer trigger | no findings | 250 files, 6447 passed |
| T017 | Admin routes: approve, decline, resend pay link, cancel by client and studio | 2 suggestions fixed | 251 files, 6473 passed |
| T018 | Stripe webhook route, pay page and return routes | 2 suggestions fixed | 253 files, 6504 passed |
| T019 | Admin list page: filters with counts, deadline and overdue chip | 1 suggestion fixed | 254 files, 6512 passed |
| T020 | Request detail page: terms, payments, notices and the state's action area | 2 warnings, 1 suggestion fixed | 255 files, 6527 passed |
| T021 | Approve panel: prefilled Chicago time, holiday slot, refusals, not-set-up state | 1 blocker fixed (AC-039 enforced in the routes) | 257 files, 6564 passed |
| T022 | Decline panel and Resend pay link on the request page | 3 warnings, 2 suggestions fixed | 258 files, 6586 passed |
| T023 | Cancellation dialogs and the refund retry | 1 warning fixed | 259 files, 6608 passed |
| T024 | Client pay pages in English and Spanish | 3 warnings fixed | 260 files, 6631 passed |
| T025 | Stripe settings for web, none for jobs, infra tests | 1 suggestion fixed | 260 files, 6635 passed |
| T026 | Manual checklist, Stripe setup notes and runbook | 6 findings fixed | 260 files, 6635 passed |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T007 `source/packages/server/src/seed/email-templates-clients.ts` (booking-declined): an empty optional `{message}` leaves an extra blank line in the mail; cosmetic, the renderer has no line collapsing and changing it is outside this task.

- T014 review: the one unexplained failure of an unrelated test seen by the implementer did not reproduce in 4 full runs (task-check plus 3 `npx vitest run`, 6433 tests each, all passing); no test identified, not caused by this feature's changes.

---

## Test Results

_Criteria coverage matrix and manual checklist outcome._

Verify run 2026-12-12: `source/scripts/task-check.sh` passed (type check, lint, format, build): 260 files, 6635 tests passed. Branch main, tree clean, 26 of 26 tasks committed.

| Criteria | Result |
| -------- | ------ |
| AC-001 to AC-040 `[auto]` | Each is named by at least one passing test (`F-16 AC-0xx` in `source/*/test/`); no gaps. Per-criterion test counts from 1 (AC-024, AC-027) to 18 (AC-034) |
| AC-041 `[device]` | In `checklist.md`: real Stripe test mode, webhook, refund, expiry. Confirmed by the user on 2026-12-12 (steps 1–7, real Stripe test mode and email) |
| AC-042 `[device]` | In `checklist.md`: phone use of admin and pay pages. Confirmed by the user on 2026-12-12 |

Scope in `features.md` is covered (see the scope table at the end of `stories.md`). Status: all 42 criteria confirmed. Amendment A2 (pay link on `SITE_URL`, status tag colours) came from this run.

---

## Amendments

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```

## Amendments

- **A1 (2026-12-11, the user):** the 400-line size guard is waived for every task of F-16. A staged diff larger than 400 lines is committed as it is, not split; the review and the checks still run on it.
- **A2 (2026-12-12, manual verification of AC-041):** two findings, fixed in task T027. (1) The pay link in the approval email used the studio-settings site URL, so a local run emailed a link to the real domain; it now starts with `SITE_URL` (the studio setting is the fallback). (2) The request status tags were all the same colour; they now have four tones (waiting, active, ended, closed).
