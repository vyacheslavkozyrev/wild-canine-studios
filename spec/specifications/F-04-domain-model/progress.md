# Progress — Domain model (F-04)

## Phase Status

**Feature status: ✅ Complete (2026-12-03)**

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-03 | Approved by the user: 47 criteria (46 auto, 1 device); decisions D1–D6 |
| UX       | ➖ Not needed | 2026-12-03 | `core` only; no user interface |
| Plan     | ✅ Complete | 2026-12-03 | Approved by the user; 16 tasks; `package-lock.json` left out of the size guard |
| Build    | ✅ Complete | 2026-12-03 | 16 of 16 tasks committed |
| Verify   | ✅ Complete | 2026-12-03 | 46 auto criteria pass; AC-047 confirmed PASS by the user |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | F-04 decisions recorded in architecture, idea and features | 3 warnings, 2 suggestions fixed; 1 deferred | 136 passed (9 files) |
| T002 | Result type, money and Chicago calendar helpers; zod added | 2 warnings fixed | 205 passed (11 files) |
| T003 | Entity types for every §3 entity (size exception) | 1 warning, 1 suggestion fixed | 211 passed (12 files) |
| T004 | Price settings, launch services and service rules (size exception) | 1 warning, 2 suggestions fixed; 1 deferred | 247 passed (14 files) |
| T005 | Order totals and extras (deposit credited as paid) | 1 blocker, 1 warning fixed | 274 passed (15 files) |
| T006 | Referral codes, shares and payouts | 2 warnings, 1 suggestion fixed | 322 passed (16 files) |
| T007 | Holiday dates and slots; Chicago wall-time instants | 2 warnings, 1 suggestion fixed; 1 deferred | 377 passed (17 files) |
| T008 | Release choices, required signers, status, changes of choice | 1 warning, 1 suggestion fixed | 412 passed (18 files) |
| T009 | Booking state machine table and exhaustive rejection | 2 warnings fixed | 968 passed (19 files) |
| T010 | Booking guards and effects; late deposit refund | 1 warning, 1 suggestion fixed | 994 passed (20 files) |
| T011 | Rescheduling rules and delivery due dates | 1 warning, 3 suggestions fixed; 1 deferred | 1021 passed (22 files) |
| T012 | Gallery window, restoring and retention | 2 warnings, 2 suggestions fixed | 1040 passed (23 files) |
| T013 | Review states, removal reasons, referral disclosure | 2 suggestions fixed | 1075 passed (24 files) |
| T014 | Booking request and signature schemas | 1 warning, 2 suggestions fixed; 1 deferred | 1129 passed (26 files) |
| T015 | Approval, selection and review schemas; no values in errors | 1 warning, 2 suggestions fixed | 1176 passed (30 files) |
| T016 | Service area as data | 2 warnings fixed | 1186 passed (31 files) |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T001 SUGGESTION `spec/documents/policies.md:111` — the gallery policy says a restore is requested by email and does not say the $20 is paid online or that the gallery reopens for 14 days. Not changed here: policy texts are versioned, need the owner's approval, and belong to F-21, which builds the restore flow.
- T004 SUGGESTION `source/packages/core/src/validate.ts:18` — `parseWith` copies the Zod issue path; a future `z.record` schema would put user-supplied keys in the path (D6). Not changed now: no T004 schema uses records; check it when a task adds one.
- T007 SUGGESTION `source/packages/core/src/holiday.ts:23` — `addDays(date, 0)` is used only to validate a calendar date; a named `parseCalendarDate` in `calendar.ts` would read better. Not changed now: T007 is near the 400-line size guard; pick it up when another task needs date validation.
- T011 SUGGESTION `source/packages/core/src/reschedule.ts:69` — every `holdSlot` error of a new slot gets the path `newSlot.startTime`, also `holiday_date_not_published` (better `newSlot.holidayDate`). Not changed now: the code is right and T011 is at the 400-line size guard.
- T014 SUGGESTION `source/packages/core/src/schemas/booking-request.ts:73` — optional `concerns` and `notes` reject an empty string with `required`; a form that sends `""` must omit the field. Not changed now: the spec does not say how blanks map, and the request form (F-14) can drop empty optional fields.

---

## Test Results

Verify run 2026-12-03 on `main` at `35315f4`: `source/scripts/task-check.sh` exit 0 (type check, lint, format check, tests, build); `PASS — tests: 31 files, 1186 passed`, 0 failed, 0 skipped. Covering tests found by the name `F-04 AC-###` in the per-test results (counts in brackets).

| Criterion | Tag | Covering tests | Result |
| --------- | --- | -------------- | ------ |
| AC-001 | auto | `source/packages/core/test/entities.test.ts` (3) | Pass |
| AC-002 | auto | `source/packages/core/test/entities.test.ts` (3) | Pass |
| AC-003 | auto | `source/packages/core/test/pricing.test.ts` (1) | Pass |
| AC-004 | auto | `source/packages/core/test/pricing.test.ts` (14) | Pass |
| AC-005 | auto | `source/packages/core/test/services.test.ts` (3) | Pass |
| AC-006 | auto | `source/packages/core/test/services.test.ts` (11) | Pass |
| AC-007 | auto | `source/packages/core/test/services.test.ts` (7) | Pass |
| AC-008 | auto | `source/packages/core/test/order-total.test.ts` (5) | Pass |
| AC-009 | auto | `source/packages/core/test/money.test.ts` (32); `source/packages/core/test/order-total.test.ts` (3) | Pass |
| AC-010 | auto | `source/packages/core/test/order-total.test.ts` (1) | Pass |
| AC-011 | auto | `source/packages/core/test/order-total.test.ts` (6) | Pass |
| AC-012 | auto | `source/packages/core/test/order-total.test.ts` (12) | Pass |
| AC-013 | auto | `source/packages/core/test/referral.test.ts` (12) | Pass |
| AC-014 | auto | `source/packages/core/test/referral.test.ts` (9) | Pass |
| AC-015 | auto | `source/packages/core/test/referral.test.ts` (13) | Pass |
| AC-016 | auto | `source/packages/core/test/referral.test.ts` (14) | Pass |
| AC-017 | auto | `source/packages/core/test/holiday.test.ts` (15) | Pass |
| AC-018 | auto | `source/packages/core/test/holiday.test.ts` (19) | Pass |
| AC-019 | auto | `source/packages/core/test/calendar.test.ts` (12); `source/packages/core/test/holiday.test.ts` (9) | Pass |
| AC-020 | auto | `source/packages/core/test/booking-state.test.ts` (19) | Pass |
| AC-021 | auto | `source/packages/core/test/booking-state.test.ts` (537) | Pass |
| AC-022 | auto | `source/packages/core/test/booking-transitions.test.ts` (11) | Pass |
| AC-023 | auto | `source/packages/core/test/booking-transitions.test.ts` (3) | Pass |
| AC-024 | auto | `source/packages/core/test/booking-transitions.test.ts` (11) | Pass |
| AC-025 | auto | `source/packages/core/test/booking-transitions.test.ts` (1) | Pass |
| AC-026 | auto | `source/packages/core/test/reschedule.test.ts` (17) | Pass |
| AC-027 | auto | `source/packages/core/test/calendar.test.ts` (37); `source/packages/core/test/gallery.test.ts` (3) | Pass |
| AC-028 | auto | `source/packages/core/test/gallery.test.ts` (10) | Pass |
| AC-029 | auto | `source/packages/core/test/gallery.test.ts` (4) | Pass |
| AC-030 | auto | `source/packages/core/test/gallery.test.ts` (2) | Pass |
| AC-031 | auto | `source/packages/core/test/delivery.test.ts` (5) | Pass |
| AC-032 | auto | `source/packages/core/test/delivery.test.ts` (5) | Pass |
| AC-033 | auto | `source/packages/core/test/release.test.ts` (12) | Pass |
| AC-034 | auto | `source/packages/core/test/release.test.ts` (3) | Pass |
| AC-035 | auto | `source/packages/core/test/release.test.ts` (8) | Pass |
| AC-036 | auto | `source/packages/core/test/release.test.ts` (12) | Pass |
| AC-037 | auto | `source/packages/core/test/review.test.ts` (17) | Pass |
| AC-038 | auto | `source/packages/core/test/review.test.ts` (14) | Pass |
| AC-039 | auto | `source/packages/core/test/review.test.ts` (4) | Pass |
| AC-040 | auto | `source/packages/core/test/schemas/booking-request.test.ts` (40) | Pass |
| AC-041 | auto | `source/packages/core/test/schemas/signature.test.ts` (13) | Pass |
| AC-042 | auto | `source/packages/core/test/schemas/approval.test.ts` (13) | Pass |
| AC-043 | auto | `source/packages/core/test/schemas/selection.test.ts` (9) | Pass |
| AC-044 | auto | `source/packages/core/test/schemas/review-submission.test.ts` (13) | Pass |
| AC-045 | auto | `source/packages/core/test/schemas/booking-request.test.ts` (1); `source/packages/core/test/schemas/errors.test.ts` (12) | Pass |
| AC-046 | auto | `source/packages/core/test/service-area.test.ts` (10) | Pass |
| AC-047 | device | checklist | Pass (user, 2026-12-03) |

Scope of F-04 in `features.md` (entities and state machine, service and price rules, order totals, referral shares, holiday slots, releases and signers, transitions and actors, gallery window, restoring and storage, review states and removal reasons, delivery due dates, validation of every request shape, service area as data) is covered by S1–S12 in `stories.md`. No gaps.

Manual checklist: `checklist.md`, 1 item (AC-047), confirmed PASS by the user on 2026-12-03.

---

## Amendments

### Amendment — 2026-12-03
**Changed**: size guard for T004 only.
**Reason**: T004 (bilingual service data and test tables) staged 402 changed lines, just over the 400-line guard. The user allowed a one-off exception. After review the code is 401 lines.
**Impact**: none on other tasks; review must not grow the change much further.

### Amendment — 2026-12-03
**Changed**: size guard for T003 only.
**Reason**: T003 (types only, one field per line as Prettier requires) staged 402 changed lines, just over the 400-line guard. The user allowed a one-off exception. After review (a missing `slots` field on `HolidayDate`) the code is 405 lines.
**Impact**: none on other tasks; review must not grow the change much further.

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```
