# Progress — Portfolio filters managed in the admin area (F-31)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-08 | Approved by the user: 19 criteria (18 auto, 1 device); decisions D1–D6 |
| UX       | ✅ Complete | 2026-12-08 | Approved by the user: 10 screens; usability review (2 major, 2 minor fixed) and visual review (5 major, 2 minor fixed); no extra links added |
| Plan     | ✅ Complete | 2026-12-08 | Approved by the user; 14 tasks |
| Build    | ✅ Complete | 2026-12-09 | 14 of 14 tasks committed |
| Verify   | ✅ Complete | 2026-12-09 | 18 of 18 auto criteria pass (177 files, 5116 tests); manual AC-019 confirmed by the user |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

None

_While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | Core: portfolio filter list schema, limits, key generator, add/rename/reorder/remove rules | 0 findings | 172 files, 4962 passed |
| T002 | Core: photos hold filter keys; checkPhotoFilters, parseFilterChoice | 1 suggestion fixed | 172 files, 4978 passed |
| T003 | repository for the portfolio filter list | 1 warning fixed | 172 files, 4990 passed |
| T004 | read functions for the portfolio filter list | 0 findings | 172 files, 4999 passed |
| T005 | change functions for the portfolio filter list | 0 findings | 173 files, 5022 passed |
| T006 | photo add and save check filters against the stored list; seed writes the launch filter list | 1 suggestion fixed | 172 files, 5025 passed |
| T007 | seed the four launch filters once, reported and never overwritten | 1 warning fixed | 172 files, 5028 passed |
| T008 | admin API routes for the portfolio filters | 1 suggestion fixed | 173 files, 5050 passed |
| T009 | admin filters page, Manage filters button, filter names in the photo list | 0 findings | 174 files, 5063 passed |
| T010 | add form and rename panel for the portfolio filters | 1 warning fixed | 175 files, 5087 passed |
| T011 | move up/down and remove with confirmation for the portfolio filters | 1 suggestion fixed, 1 deferred | 177 files, 5104 passed |
| T012 | photo add and edit forms read the filter list | 1 warning, 1 suggestion fixed | 177 files, 5108 passed |
| T013 | public portfolio reads the filter list from the database | 2 warnings, 1 suggestion fixed | 177 files, 5116 passed |
| T014 | documentation and the manual checklist for the portfolio filters | 0 findings | 177 files, 5116 passed |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T011 filters-list.tsx (Move column): the first and last rows leave out the Move button instead of keeping an empty fixed slot (visual review open point 1, user approved); not simple to fix without a fixed-width slot.

---

## Test Results

_Criteria coverage matrix and manual checklist outcome._

Verify run 2026-12-09: `source/scripts/task-check.sh` PASS, 177 files, 5116 tests passed.

| Criterion | Covering tests (`source/*/test/`) |
| --- | --- |
| AC-001, AC-002 | core `portfolio-filters.test.ts` |
| AC-003 | core `portfolio.test.ts`, `catalog-documents.test.ts` |
| AC-004 | server `seed.test.ts` |
| AC-005 | server `content-read.test.ts`, `portfolio-filter-changes.test.ts`, repository contract tests |
| AC-006 | web `admin-portfolio-filters.test.tsx`, `admin-portfolio-list.test.tsx`; server `content-admin-read.test.ts` |
| AC-007 | web `admin-portfolio-filters-forms.test.tsx`, `api-portfolio-filters.test.ts`, `api-admin-guarded.test.ts`; server `portfolio-filter-changes.test.ts` |
| AC-008 | web `admin-portfolio-filters-forms.test.tsx`, `api-portfolio-filters.test.ts`; server `portfolio-filter-changes.test.ts` |
| AC-009 | web `admin-portfolio-filters-order.test.tsx`, `api-portfolio-filters.test.ts`; server `portfolio-filter-changes.test.ts` |
| AC-010 | web `admin-portfolio-filters-remove.test.tsx`, `api-portfolio-filters.test.ts`; server `portfolio-filter-changes.test.ts`; core `portfolio-filters.test.ts` |
| AC-011 | web `admin-portfolio-filters.test.tsx`; server `content-admin-read.test.ts`, `portfolio-filter-changes.test.ts` |
| AC-012 | web `admin-add-photo.test.tsx`, `admin-edit-photo.test.tsx`; server `portfolio-changes.test.ts`, `content-portfolio.test.ts` |
| AC-013 | web `admin-portfolio-list.test.tsx` |
| AC-014 | server `portfolio-changes.test.ts`, `content-portfolio.test.ts` |
| AC-015, AC-016, AC-017 | web `portfolio-page.test.tsx` |
| AC-018 | web `api-portfolio.test.ts` |
| AC-019 `[device]` | `checklist.md` (not yet run) |

Gaps: none automated. Manual: AC-019 awaiting the user's result. Verify stays Pending.

---

## Amendments

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```

### Amendment — 2026-12-09
**Changed**: none (process exception recorded here).
**Reason**: T001's staged diff is 420 changed lines, over the 400-line size guard; the user waived the size limit for the whole of F-31 ("please waive size limit for this feature").
**Impact**: the size guard does not stop any F-31 task. Tasks stay as planned (no split of T001); review and the check still run on every task.
