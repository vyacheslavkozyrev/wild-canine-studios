# Progress — Holiday mini sessions (F-12)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-07 | Approved by the user: 26 criteria (25 auto, 1 device); decisions D1–D6 |
| UX       | ✅ Complete | 2026-12-07 | Approved by the user with Claude's recommendations: 12 screens; usability review (3 findings fixed or recorded) and visual review (5 findings fixed); save error placed above the button on screen 09 |
| Plan     | ✅ Complete | 2026-12-07 | Approved by the user; 13 tasks |
| Build    | 🔄 In Progress |      | 22 of 22 tasks committed |
| Verify   | 🔄 In Progress | 2026-12-08 | Second run after Amendment 2026-12-08: all 25 automated criteria pass (4664 tests); awaiting manual checklist (AC-025, admin list labels, band styling) |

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
| T022 | Read dates saved in the old shape; tested through a fake Cosmos database | 0 findings | 159 files, 4676 passed |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._


---

## Test Results

Run 2026-12-08 (after Amendment 2026-12-08): `source/scripts/task-check.sh` PASS, 158 files, 4664 tests passed. Branch main, tree clean, 22 of 22 tasks committed, no skipped tests.

| Criterion | Covered by (test files naming `F-12 AC-0xx`) | Result |
| --- | --- | --- |
| AC-001 | core holiday-documents.test.ts (4) | pass |
| AC-002 | server documents.test.ts, repositories-cosmos.test.ts (6) | pass |
| AC-003 | server holiday-changes.test.ts, core holiday-documents.test.ts (17) | pass |
| AC-004 | holiday-changes.test.ts, holiday-documents.test.ts, admin-holiday-page.test.tsx (7) | pass |
| AC-005 | holiday-changes.test.ts, holiday-documents.test.ts (6) | pass |
| AC-006 | holiday-changes.test.ts, holiday-documents.test.ts (8) | pass |
| AC-007 | admin-holidays-list.test.tsx (7) | pass |
| AC-008 | admin-holiday-page.test.tsx (5) | pass |
| AC-009 | admin-holidays-list.test.tsx, holiday-read.test.ts (5) | pass |
| AC-010 | admin-add-holiday.test.tsx (5) | pass |
| AC-011 | admin-add-holiday.test.tsx, admin-holiday-page.test.tsx (5) | pass |
| AC-012 | admin-add-holiday.test.tsx, admin-holiday-page.test.tsx (7) | pass |
| AC-013 | admin-holiday-page.test.tsx (12) | pass |
| AC-014 | admin-add-holiday.test.tsx, admin-holiday-page.test.tsx (5) | pass |
| AC-015 | admin-add-holiday.test.tsx, admin-holiday-page.test.tsx (7) | pass |
| AC-016 | admin-holiday-slots.test.tsx (6) | pass |
| AC-017 | admin-holiday-slots.test.tsx (3) | pass |
| AC-018 | admin-holiday-slots.test.tsx (6) | pass |
| AC-019 | holiday-offer.test.ts, holiday-read.test.ts (8) | pass |
| AC-020 | holiday-offer.test.tsx, home-holiday-offer.test.tsx (3) | pass |
| AC-021 | holiday-offer.test.tsx, services-holiday-offer.test.tsx (4) | pass |
| AC-022 | content-access.test.ts, home-holiday-offer.test.tsx, services-holiday-offer.test.tsx (5; JSON-LD and title test from T014) | pass |
| AC-023 | content-access.test.ts, holiday-changes.test.ts (3) | pass |
| AC-024 | holiday-offer.test.ts, holiday-read.test.ts (6) | pass |
| AC-026 | api-admin-guarded.test.ts, api-admin-holidays.test.ts (29) | pass |
| AC-025 `[device]` | `checklist.md` (rewritten for two windows) | awaiting the user |

Also in `checklist.md`, not tied to a criterion: browser check of the admin Holiday dates list labels (text, not keys) and of the public band styling against screens 10-12.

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

### Amendment — 2026-12-08 (T022)
**Changed**: `plan.md` (task T022)
**Reason**: Manual check: a holiday date saved in the old shape (one start and end time, 20-minute slots) made the whole admin list unreadable ("Couldn't load the holiday dates"). The owner chose to convert old dates when read.
**Impact**: T022 in `core`; the manual checklist runs again afterwards.

### Amendment — 2026-12-08 (list labels)
**Changed**: `holidays-list.tsx` marked `"use client"` (no new task; one line, no behaviour change)
**Reason**: Manual check: the admin list showed label keys. The list was rendered straight from a server page, so `useTranslations` read the public messages, which have no `Admin` section; the admin provider only reaches client components. Not a stale dev server. Tests did not catch it because they render the list under a provider.
**Impact**: none; the manual check of the list labels runs again.
