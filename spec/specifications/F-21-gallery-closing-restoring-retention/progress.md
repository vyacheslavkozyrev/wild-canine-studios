# Progress — Gallery closing, restoring and retention (F-21)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-17 | 52 criteria (50 auto, 2 device) |
| UX       | ✅ Complete | 2026-12-17 | Approved by the user |
| Plan     | ✅ Complete | 2026-12-17 | Approved by the user |
| Build    | 🔄 In Progress |      | 8 of 22 tasks committed |
| Verify   | ⏳ Pending  |      | Criteria coverage and the manual checklist |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

_Format: While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | Record F-21 decisions in architecture.md | 0 findings | 330 files, 7724 passed |
| T002 | Gallery document additions, payment kind restoring | 1 suggestion fixed | 330 files, 7735 passed |
| T003 | Closing and reminder rules | 1 warning fixed (failed reminder stays due) | 332 files, 7776 passed |
| T004 | Restoring and retention rules | 0 findings, 1 suggestion deferred | 333 files, 7813 passed |
| T005 | Gallery lifecycle repositories | 1 suggestion fixed | 334 files, 7828 passed |
| T006 | closeDueGalleries | 1 warning fixed (pay path test) | 335 files, 7839 passed |
| T007 | Storage deletion ports | 0 findings | 336 files, 7848 passed |
| T008 | Retention deleteExpiredGalleries | 0 findings | 337 files, 7856 passed (one unexplained failure on a first run, not reproduced in 4 reruns) |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._
- T004 source/packages/core/src/gallery-restore.ts:11-19: `OPEN_STATUSES` and the gallery date type duplicate `gallery.ts`; sharing them needs new exports from core, left for a later task.

---

## Test Results

_Criteria coverage matrix and manual checklist outcome._

---

## Amendments

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```
