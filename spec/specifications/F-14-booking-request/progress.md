# Progress — Booking request (F-14)

**Feature status: ✅ Complete (2026-12-10)**

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-10 | Approved by the user: 39 criteria (37 auto, 2 device); decisions D1–D7 |
| UX       | ✅ Complete | 2026-12-10 | Approved by the user with Claude's recommendations: 11 screens; usability review (5 findings fixed) and visual review (6 findings fixed); location hint shortened to "Never published." |
| Plan     | ✅ Complete | 2026-12-10 | Approved by the user; 16 tasks |
| Build    | ✅ Complete | 2026-12-10 | 17 of 17 tasks committed |
| Verify   | ✅ Complete | 2026-12-10 | 37 `[auto]` criteria pass (209 files, 5738 tests); AC-038 and AC-039 reported PASS by the user; the email delivery of AC-039 not exercised (no `EMAIL_CONNECTION` locally) |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

_While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | Record the F-14 decisions (architecture §3, decision 39) | no findings | 196 files, 5508 passed |
| T002 | Preferred choices: time bands and `validatePreferredChoices` | 1 suggestion fixed | 197 files, 5537 passed |
| T003 | The request schema `sessionRequestSchema` | 2 suggestions fixed | 198 files, 5586 passed |
| T004 | Booking document and `buildRequestedBooking` | no findings | 199 files, 5596 passed |
| T005 | Booking repository, conditional holiday write (`putIfVersion`), referred-booking reader | no findings (size guard waived) | 199 files, 5612 passed |
| T006 | The request guard: rate limit and duplicate window | 1 warning, 2 suggestions fixed | 200 files, 5620 passed |
| T007 | `requestSession` for date choices (honeypot, validate, duplicate, referral, store) | 1 suggestion fixed | 201 files, 5636 passed |
| T008 | Holiday mini path of `requestSession`: conditional hold, `slot_taken`, undo | no findings | 202 files, 5650 passed |
| T009 | The request emails (`sendRequestEmails`) and the `onStored` hook of `requestSession`; the route in T011 wires them | 2 suggestions fixed | 203 files, 5662 passed |
| T010 | `bookingFormData` and the rate-limited `checkReferralCode` | 1 suggestion fixed | 204 files, 5670 passed |
| T011 | Routes `POST /api/book` and `POST /api/book/referral-code`, wired to the emails | 1 suggestion fixed, 2 deferred | 205 files, 5685 passed |
| T012 | The page `/book` and `/es/book`, services, unavailable state, messages | no findings | 206 files, 5688 passed |
| T013 | The form, part one: service cards, date choices with time bands, holiday slot list | 1 suggestion fixed | 207 files, 5699 passed |
| T014 | The form, part two: location, details, pets, referral field, notes, 18+ box | 1 warning fixed | 208 files, 5712 passed |
| T015 | The form, part three: send, errors, honeypot, receipt | 3 warnings, 1 suggestion fixed | 209 files, 5738 passed |
| T016 | The manual checklist (AC-038, AC-039) and the CLAUDE.md note | 3 warnings fixed (+ container name corrected) | 209 files, 5738 passed |
| T017 | The AC-017 focus move in a layout effect (flaky test fix) | no findings (review report not received; diff read by the orchestrator) | 209 files, 5738 passed (9 full runs green) |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T011 `source/packages/core/src/booking-request.ts:28` (fingerprint): it matches AC-027's "same email, service and choices", but a repeat within 10 minutes that corrects the location, pets or notes gets the earlier receipt and the correction is dropped silently. Kept as the spec words it; revisit with the form (T015) if a visitor-facing message is wanted.
- T011 `source/apps/web/app/api/book/book-endpoint.ts:50` (clientAddress): a request with no `X-Forwarded-For` shares one `unknown` bucket. Container Apps ingress always sets the header; recheck at the first Azure deployment.

---

## Test Results

**Manual checklist (2026-12-10):** AC-038 PASS, AC-039 PASS, both reported by the user. The two emails were not sent locally (no `EMAIL_CONNECTION`); their delivery stays to check with a real connection.

Verify second run 2026-12-10 (after T017). `source/scripts/task-check.sh` PASSED twice (exit 0): 209 files, 5738 tests passed, 0 failed. The AC-017 focus test in `source/apps/web/test/booking-form-send.test.tsx` passed in both full runs. The earlier failure note (intermittent AC-017 focus) is closed.

Coverage of the 37 `[auto]` criteria (files under the workspace `test/` folders; every criterion has at least one naming test, all passing):

| AC | Tests |
| -- | ----- |
| 001 | web book-page |
| 002 | server booking-form-read; web book-page |
| 003 | web book-page |
| 004 | web api-book, book-page |
| 005 | core schemas/session-request, preferred-choices; web booking-form-choices |
| 006 | core preferred-choices |
| 007, 008 | server booking-form-read; web booking-form-choices |
| 009 | core schemas/session-request; server booking-request-holiday |
| 010 | web booking-form-choices |
| 011-016, 018 | core schemas/session-request; web booking-form-details |
| 017 | web booking-form-send |
| 019 | web booking-form-details |
| 020 | core booking-request; server booking-request-session |
| 021 | server booking-request-guard, booking-form-read; web api-book |
| 022 | core booking-request; server booking-request-session, repositories-memory |
| 023 | core booking-request; server booking-request-session |
| 024 | web booking-form-send |
| 025, 026, 028 | server booking-request-emails, booking-request-session |
| 027 | server booking-request-guard, booking-request-session; web booking-form-send |
| 029 | server booking-request-session; web booking-form-send |
| 030, 033 | server booking-request-holiday |
| 031 | server booking-request-holiday, repositories-cosmos; web booking-form-send |
| 032 | server booking-request-holiday, booking-form-read |
| 034, 035 | server booking-request-session, booking-request-guard; web api-book, booking-form-send |
| 036 | web api-book |
| 037 | web booking-form-choices, booking-form-details |

Manual (`[device]`): AC-038 and AC-039 in `checklist.md`, both pending.

---

## Amendments

### Amendment — 2026-12-10 (T017)
**Changed**: `plan.md` (new task T017)
**Reason**: Verify found `F-14 AC-017` focus tests in `booking-form-send.test.tsx` failing intermittently under the full parallel run (focus is `body` instead of the first refused field).
**Impact**: Build goes back to in progress (16 of 17); Verify re-runs after T017.

### Amendment — 2026-12-10
**Changed**: none (process waiver)
**Reason**: T005 came to about 575 changed lines, over the 400-line size guard. The user chose to keep it whole and waived the size guard for all of F-14.
**Impact**: none; later tasks may exceed 400 lines.

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```
