# Progress — Service and price settings (F-11)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-06 | Approved by the user: 24 criteria (23 auto, 1 device; 25 with AC-025 added at UX); decisions D1–D7; size guard waived by the user for this run |
| UX       | ✅ Complete | 2026-12-06 | Approved by the user with Claude's recommendations: 13 screens; usability review (2 major fixed) and visual review (4 minor fixed); stories amended (AC-015, AC-025 added) |
| Plan     | ✅ Complete | 2026-12-06 | Approved by the user; 11 tasks |
| Build    | ✅ Complete | 2026-12-06 | 11 of 11 tasks committed |
| Verify   | ✅ Complete | 2026-12-07 | 24 of 24 auto criteria pass (127 files, 4134 tests); manual AC-024 confirmed by the user; one refused field at a time kept as in F-08 (deferred finding) |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | Record the F-11 booking terms and catalog decisions | 0 blockers, 1 warning, 1 suggestion fixed | 3791 passed (118 files) |
| T002 | Booking terms in core | 0 blockers, 0 warnings, 2 suggestions fixed, 1 deferred | 3825 passed (119 files) |
| T003 | Order totals, deposit and due date from the booking terms | 0 blockers, 0 warnings, 1 suggestion fixed | 3834 passed (119 files) |
| T004 | Catalog rules for the admin area | 0 blockers, 1 warning fixed, 1 suggestion deferred | 3897 passed (120 files) |
| T005 | Admin read and change functions for the catalog | 1 blocker, 0 warnings, 1 suggestion fixed | 3948 passed (121 files); emulator contract 47 passed |
| T006 | Admin catalog routes | 1 blocker, 0 warnings, 1 suggestion fixed | 3996 passed (122 files) |
| T007 | Services list in the admin area | 0 blockers, 1 warning fixed | 4015 passed (123 files) |
| T008 | Move services up and down | 0 blockers, 1 warning, 2 suggestions fixed | 4028 passed (124 files) |
| T009 | Prices and delivery form | 0 blockers, 1 warning, 1 suggestion fixed | 4065 passed (125 files) |
| T010 | Edit a service | 0 blockers, 1 warning, 3 suggestions fixed, 1 deferred | 4110 passed (126 files) |
| T011 | Add a service | 0 blockers, 1 warning, 2 suggestions fixed | 4134 passed (127 files) |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T002 `source/packages/core/src/booking-terms.ts:9-14` repeats the `text` and `count` schema helpers of `services.ts`; sharing them means exporting from `services.ts` or `validate.ts`, files outside T002's plan line (reason: scope).
- T004 `source/packages/core/src/catalog-admin.ts:46-56` repeats the price-after-discount-covers-deposit check of `validateService` (`services.ts:85-93`); sharing it means a helper exported from `services.ts`, a file outside T004's plan line, and aligning `validateService`'s percent error path (reason: scope).
- T010 `source/apps/web/components/admin/services/service-form.tsx` shows one refused field at a time, while screen 07 draws two ("Please fix 2 fields: Name — Spanish, Price."); `core` reports the first issue only (`validate.ts` `parseWith`, F-04 D6) and D7 says the forms work as F-08's, whose studio form shows one field at a time against its screen 09 too. Showing every wrong field needs either `core` results with all issues or browser checks through `core`, for the F-08 and F-11 forms together (reason: spec D7 and the F-08 precedent; a decision for the user at Verify, not a T010 change). The summary already counts and names several fields. At Verify (2026-12-07) kept as is: one refused field at a time, as F-08; showing all of them is a possible follow-up for the F-08 and F-11 forms together.

---

## Test Results

_Criteria coverage matrix and manual checklist outcome._

### Verify run — 2026-12-07

`source/scripts/task-check.sh` on `main` at `131eef7`: **PASS — tests: 127 files, 4134 passed** (type check, lint, format, tests, build); no skipped or focused tests.

| Criterion | Tag | Covering tests (all passed) |
|---|---|---|
| AC-001 | auto | `core/test/booking-terms.test.ts` (build, copy, settings in force, inactive refused, field path and code, no clock, copy); `scripts/test/documents.test.ts` |
| AC-002 | auto | `core/test/booking-terms.test.ts` (terms schema), `core/test/entities.test.ts`, `core/test/schemas/booking-request.test.ts` (body with terms does not set them; type has no terms); `scripts/test/documents.test.ts` |
| AC-003 | auto | `core/test/booking-terms.test.ts` (table: same totals, deposit and due date after catalog change and inactive; `depositDue`), `core/test/delivery.test.ts`, `core/test/reschedule.test.ts` |
| AC-004 | auto | `web/test/admin-services-list.test.tsx`; `server/test/content-admin-read.test.ts` |
| AC-005 | auto | `web/test/admin-services-list.test.tsx` (launch services in order); launch pricing values in `web/test/admin-prices-form.test.tsx` AC-017 |
| AC-006 | auto | `web/test/admin-services-list.test.tsx` (unavailable), `web/test/admin-service-form.test.tsx` (404, unavailable) |
| AC-007 | auto | `web/test/admin-service-form.test.tsx` |
| AC-008 | auto | `web/test/admin-service-form.test.tsx`, `web/test/api-admin-services.test.ts`, `server/test/content-change-catalog.test.ts` |
| AC-009 | auto | `web/test/admin-service-form.test.tsx` |
| AC-010 | auto | `web/test/admin-service-form.test.tsx` |
| AC-011 | auto | `web/test/admin-service-form.test.tsx`, `server/test/content-change-catalog.test.ts`, `server/test/content-admin-read.test.ts` (`not_found`) |
| AC-012 | auto | `web/test/admin-add-service.test.tsx` |
| AC-013 | auto | `core/test/catalog-admin.test.ts` (id table), `server/test/content-change-catalog.test.ts`, `web/test/api-admin-services.test.ts` (reserved ids), `web/test/admin-add-service.test.tsx` |
| AC-014 | auto | `web/test/admin-add-service.test.tsx` |
| AC-015 | auto | `web/test/admin-services-order.test.tsx`, `web/test/admin-prices-form.test.tsx` (typed prices kept) |
| AC-016 | auto | `web/test/admin-services-order.test.tsx`, `core/test/catalog-admin.test.ts`, `server/test/content-change-catalog.test.ts`, `server/test/repositories-cosmos.test.ts` |
| AC-017 | auto | `web/test/admin-prices-form.test.tsx`, `server/test/content-admin-read.test.ts` |
| AC-018 | auto | `web/test/admin-prices-form.test.tsx`, `server/test/content-change-catalog.test.ts` |
| AC-019 | auto | `web/test/admin-prices-form.test.tsx`, `core/test/catalog-admin.test.ts` |
| AC-020 | auto | `web/test/admin-prices-form.test.tsx`, `server/test/content-change-catalog.test.ts` |
| AC-021 | auto | `core/test/catalog-admin.test.ts` |
| AC-022 | auto | `server/test/content-change-catalog.test.ts`, `server/test/repositories-cosmos.test.ts` |
| AC-023 | auto | `web/test/api-admin-services.test.ts`, `web/test/api-admin-guarded.test.ts` |
| AC-024 | device | `checklist.md` — passed (user, 2026-12-07) |
| AC-025 | auto | `web/test/admin-service-form.test.tsx`, `web/test/admin-add-service.test.tsx`, `web/test/admin-prices-form.test.tsx` |

Gaps: none. Scope of F-11 in `features.md` is covered (see `stories.md` Requirement Coverage).

Manual checklist: 1 entry (AC-024), passed (user, 2026-12-07).

---

## Amendments

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```

### Amendment — 2026-12-06
**Changed**: `stories.md` AC-013 (reserved ids `new` and `order`), `architecture.md` decision 32 D2, `plan.md` T006
**Reason**: found at T006 review: a service with the id `new` or `order` would clash with `/admin/services/new` and `PUT /api/admin/services/order`
**Impact**: none re-run; `serviceIdFromName` fixed and tested in T006
