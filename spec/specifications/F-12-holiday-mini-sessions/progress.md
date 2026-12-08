# Progress — Holiday mini sessions (F-12)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-07 | Approved by the user: 26 criteria (25 auto, 1 device); decisions D1–D6 |
| UX       | ✅ Complete | 2026-12-07 | Approved by the user with Claude's recommendations: 12 screens; usability review (3 findings fixed or recorded) and visual review (5 findings fixed); save error placed above the button on screen 09 |
| Plan     | ✅ Complete | 2026-12-07 | Approved by the user; 13 tasks |
| Build    | 🔄 In Progress |      | 14 of 21 tasks committed |
| Verify   | 🔄 In Progress | 2026-12-07 | Automated criteria pass; awaiting manual checklist AC-025 |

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
| T013 | Holiday band on the home and services pages; size guard waived for F-12 | 0 findings | 158 files, 4632 passed |
| T014 | AC-022 structured data and title test (tests only); services test file not changed because that page has no JSON-LD | 0 findings | 158 files, 4634 passed |
| T015 | Docs for several time windows per date | 0 findings | 158 files, 4634 passed |
| T016 | Core: several windows per date, per-window lock; temporary bridge in server and web (T017-T021 redo it) | 0 findings | 158 files, 4640 passed |
| T017 | Server tests for the per-window lock and sessions with end times (code already done in T016) | 0 findings | 158 files, 4643 passed |
| T018 | Route tests for windows (code already done in T016) | 0 findings | 158 files, 4651 passed |
| T019 | List page with windows | 0 findings | 158 files, 4652 passed |
| T020 | Windows editor in the add and edit forms; no test asserts focus after Remove | 0 findings | 158 files, 4664 passed |
| T021 | Public band with windows; band layout checked against the SVGs by reading, not rendered | 0 findings | 158 files, 4664 passed |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._


---

## Test Results

Run 2026-12-07: `source/scripts/task-check.sh` PASS, 158 files, 4632 tests passed. Branch main, tree clean, 21 of 13 tasks committed.

| Criterion | Covered by | Result |
| --- | --- | --- |
| AC-001 to AC-024, AC-026 | tests naming `F-12 AC-0xx` (every one has at least 3) | pass |
| AC-022 last sentence (no more than the offer text in structured data and title) | no test; verified by code read: `localBusiness()` and `pageMetadata()` take no offer, and the band is only a child element | pass by read |
| AC-025 `[device]` | `checklist.md` | awaiting the user |

Feature scope in `features.md` is covered by the criteria (Requirement Coverage table).


---

## Amendments

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```

### Amendment — 2026-12-07
**Changed**: `plan.md` (new task T014)
**Reason**: Verify found no test for the last sentence of AC-022 (the band adds nothing to the structured data and title beyond the offer's own text); the code has no path for it, but the criterion is `[auto]`.
**Impact**: T014 runs before Verify is repeated; the manual checklist (`checklist.md`) is unchanged.

### Amendment — 2026-12-08
**Changed**: `stories.md` (D1, D3, D5; AC-001, 003, 006, 007, 008, 010–013, 020, 024, 025; coverage), screens 01 and 03–12 redrawn and approved by the user (`screens.md`), `plan.md` (tasks T015–T021, rationale)
**Reason**: Manual check of AC-025: the photographer needs several time windows per holiday date, each window one session of its own length, not a fixed 20-minute slot.
**Impact**: T015–T021 rework the model, the server functions, the routes, the three admin pages and the public band; Verify runs again afterwards, and the manual checklist (`checklist.md`) is updated for two windows. Also open from the same check: the admin label keys that showed as text were a stale dev server, to be confirmed by the owner after a restart.
