# Progress — Photo selection and final payment (F-19)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-15 | Approved by the user: 48 criteria (46 auto, 2 device); decisions D1–D9 |
| UX       | ✅ Complete | 2026-12-15 | Approved by the user: 15 screens; usability review (1 major, 1 minor fixed), visual review (1 major, 1 minor fixed); build notes recorded in screens.md |
| Plan     | ✅ Complete | 2026-12-15 | Approved by the user; 18 tasks |
| Build    | ✅ Complete |      | 18 of 18 tasks committed |
| Verify   | ✅ Complete | 2026-12-15 | 46 auto criteria covered by passing tests; AC-047 and AC-048 passed by the user |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

None.

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | Record the F-19 decisions in architecture.md (Order document, decision 46) | 0 findings | PASS: 301 files, 7274 passed |
| T002 | the selection rule and the counts in core | 0 findings | PASS: 302 files, 7291 passed |
| T003 | the payable amount and the order lines in core | 1 warning, 1 suggestion fixed | 303 files, 7304 passed |
| T004 | the order document and its transitions in core | 1 warning fixed | 305 files, 7330 passed |
| T005 | the balance payment kind and the share rule in core | 0 findings | 306 files, 7336 passed |
| T006 | the order repository, in memory and in Cosmos DB | 2 suggestions fixed | 307 files, 7351 passed |
| T007 | the payment gateway for the balance checkout | 0 findings | 307 files, 7358 passed |
| T008 | the selection change functions in server | 0 findings; size guard waived by the user | 308 files, 7372 passed |
| T009 | pay and confirm the balance in server | 0 findings | 309 files, 7384 passed |
| T010 | the webhook for the balance payment | 0 findings | 310 files, 7393 passed |
| T011 | the referrer share and the paid time in the referred-booking reader | 0 findings | 311 files, 7402 passed |
| T012 | the client read with the selection, the order lines and the payable state | 0 findings | 311 files, 7413 passed |
| T013 | the selection, pay and confirm routes | 0 findings | 312 files, 7426 passed |
| T014 | the selection grid on the client gallery | 1 suggestion fixed | 313 files, 7432 passed |
| T015 | the order card, the pay button and the phone sheet | 0 blockers, 0 warnings, 1 suggestion deferred | 314 files, 7443 passed |
| T016 | the return from checkout and the order states on the gallery page | 0 blockers, 0 warnings, 1 suggestion deferred | 315 files, 7465 passed |
| T017 | the setup notes and the manual checklist | 3 warnings fixed | 315 files, 7465 passed |
| T018 | the layer and docs tests of the order code | 0 findings | 316 files, 7476 passed |

---

## Waivers

- 2026-12-15: the user waived the 400-line size guard for the whole of F-19 (T008 was 509 changed lines, mostly tests). Review and the check still run on every task.

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- source/apps/web/components/gallery/gallery-selection.tsx (refresh interval): polls every 3 s with no upper bound while the order awaits its webhook; a cap needs a spec decision on what the page then says (T016 review).

---

## Test Results

_Criteria coverage matrix and manual checklist outcome._

Verified 2026-12-15: `task-check.sh` PASS, 316 files, 7476 tests passed.

- AC-001 to AC-046 `[auto]`: each named by at least one passing test (`F-19 AC-0NN` in source/*/test). AC-034 is named together with AC-028 in packages/server/test/order-webhook.test.ts.
- AC-048 `[device]`: passed 2026-12-15 (local Stripe test mode).
- AC-047 `[device]`: passed 2026-12-15 (phone).
- Feature scope in features.md covered by the criteria (stories.md traceability table).

---

## Amendments

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```
