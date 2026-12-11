# Progress — Booking request (F-14)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-10 | Approved by the user: 39 criteria (37 auto, 2 device); decisions D1–D7 |
| UX       | ✅ Complete | 2026-12-10 | Approved by the user with Claude's recommendations: 11 screens; usability review (5 findings fixed) and visual review (6 findings fixed); location hint shortened to "Never published." |
| Plan     | ✅ Complete | 2026-12-10 | Approved by the user; 16 tasks |
| Build    | ✅ Complete | 2026-12-10 | 16 of 16 tasks committed |
| Verify   | ⏳ Pending  |      | Criteria coverage and the manual checklist |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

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

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T011 `source/packages/core/src/booking-request.ts:28` (fingerprint): it matches AC-027's "same email, service and choices", but a repeat within 10 minutes that corrects the location, pets or notes gets the earlier receipt and the correction is dropped silently. Kept as the spec words it; revisit with the form (T015) if a visitor-facing message is wanted.
- T011 `source/apps/web/app/api/book/book-endpoint.ts:50` (clientAddress): a request with no `X-Forwarded-For` shares one `unknown` bucket. Container Apps ingress always sets the header; recheck at the first Azure deployment.

---

## Test Results

_Criteria coverage matrix and manual checklist outcome._

---

## Amendments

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
