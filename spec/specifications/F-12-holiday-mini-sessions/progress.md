# Progress — Holiday mini sessions (F-12)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-07 | Approved by the user: 26 criteria (25 auto, 1 device); decisions D1–D6 |
| UX       | ✅ Complete | 2026-12-07 | Approved by the user with Claude's recommendations: 12 screens; usability review (3 findings fixed or recorded) and visual review (5 findings fixed); save error placed above the button on screen 09 |
| Plan     | ✅ Complete | 2026-12-07 | Approved by the user; 13 tasks |
| Build    | 🔄 In Progress |      | 12 of 13 tasks committed |
| Verify   | ⏳ Pending  |      | Criteria coverage and the manual checklist |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | Record the F-12 decisions (architecture decision 34, §3 HolidayDate storage) | 0 findings | 146 files, 4426 passed |
| T002 | Holiday date documents and change rules in `core` (521 changed lines; size guard waived by the user for this task, 2026-12-07) | 0 findings | 147 files, 4460 passed |
| T003 | Holiday offer rules in `core` | 0 findings | 148 files, 4480 passed |
| T004 | Holiday date repository (memory and Cosmos DB, catalog container) | 0 findings | 148 files, 4500 passed |
| T005 | Holiday change functions (save, delete, close or reopen a slot) and the holidays tag | 0 findings | 149 files, 4515 passed |
| T006 | Holiday read functions (admin reader, public offer and free slots) | 0 findings | 150 files, 4527 passed |
| T007 | Admin holiday routes (add, edit, delete, close or reopen a slot); size guard waived by the user for this task, 2026-12-07 | 0 findings | 151 files, 4546 passed |
| T008 | Holiday dates list page; size guard waived by the user for this task, 2026-12-07 | 0 findings | 152 files, 4557 passed |
| T009 | Add holiday date page; size guard waived by the user for this task, 2026-12-07; form shows one error at a time, not three as on screen 05 (accepted by the user) | 0 findings | 153 files, 4585 passed |
| T010 | Holiday date page (editable and locked); size guard waived by the user for this task, 2026-12-07; refused unpublish shows both summary and band (accepted) | 0 findings | 154 files, 4606 passed |
| T011 | Slot close/reopen buttons and delete; size guard waived by the user for this task and the rest of F-12, 2026-12-07 | 0 findings | 155 files, 4619 passed |
| T012 | Holiday band component and cached read; size guard waived for F-12; band omits eyebrow, 'Holiday minis are back' heading and price line drawn on screens 10-12 (AC-020 governs; accepted); AC-022 test deferred to T013 | 0 findings | 156 files, 4622 passed |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T012 `source/apps/web/site/content.ts:214`: the unreadable-dates path of `holidayOffer()` (AC-022) has no test here; `unstable_cache` needs a faked `next/cache` as in `content-access.test.ts`, otherwise a test would pass on the catch by accident. Planned in T013.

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
