# Progress — Admin dashboard (F-23)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-18 | Approved by the user: 39 criteria (38 auto, 1 device) |
| UX       | ✅ Complete | 2026-12-18 | Approved by the user: 4 screens; usability review (1 minor fixed), visual review (1 major fixed) |
| Plan     | ✅ Complete | 2026-12-18 | Approved by the user; 14 tasks |
| Build    | ✅ Complete | 2026-12-18 | 14 of 14 tasks committed |
| Verify   | ✅ Complete | 2026-12-18 | AC-001..AC-038 covered by passing tests; AC-039 confirmed by the user |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | record the F-23 decisions in architecture.md | no findings | 373 files, 8297 passed |
| T002 | booking panels in core: state counts, requests, upcoming sessions, row limit | no findings | 374 files, 8306 passed |
| T003 | missing signatures in core | no findings | 375 files, 8310 passed |
| T004 | delivery panels in core: photos to deliver, waiting for the client | no findings | 376 files, 8324 passed |
| T005 | money panels in core: payment totals, referral shares owed | 1 suggestion fixed | 377 files, 8334 passed |
| T006 | gallery deadlines in core: galleries closing, photos being deleted | no findings | 378 files, 8343 passed |
| T007 | list-all reads for payments and orders (memory and Cosmos) | 1 suggestion fixed | 378 files, 8347 passed |
| T008 | list-all reads for releases, referral shares and payouts (memory and Cosmos) | 1 warning fixed | 378 files, 8353 passed |
| T009 | emulator contract run of the new list-all reads (Cosmos code landed in T007 and T008) | no code change | emulator: 124 passed |
| T010 | readDashboard: one read-only server function with per-panel failure isolation | 1 warning, 1 suggestion fixed | 379 files, 8360 passed |
| T011 | dashboard texts and panel building blocks (shell, row, error notice, and N more) | no findings | 380 files, 8367 passed |
| T012 | the ten dashboard panels and the payments table, with row links | 1 suggestion fixed | 381 files, 8392 passed |
| T013 | the dashboard page: panels in the grid and the compact Go to link row | 1 suggestion fixed | 381 files, 8394 passed |
| T014 | the manual checklist and the CLAUDE.md note for the dashboard | docs only, read by the orchestrator | 381 files, 8394 passed |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

---

## Test Results

AC-001..AC-038 `[auto]`: all covered by passing tests naming them (task-check PASS, 381 files, 8394 passed). Test files: core `dashboard-bookings`, `dashboard-signatures`, `dashboard-delivery`, `dashboard-money`, `dashboard-galleries`; server `dashboard-read`; web `admin-dashboard`, `admin-dashboard-panel`, `admin-dashboard-panels`. AC-003, AC-015 and AC-025 are named in multi-ID test titles (`admin-dashboard-panels.test.tsx`, `dashboard-read.test.ts`).
AC-039 `[device]`: passed. The user ran the checklist and reported the dashboard looks good (2026-12-18).
Scope in features.md (F-23 dashboard) is covered by the criteria. Gaps: none.

---

## Amendments

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```

### Amendment — 2026-12-18
**Changed**: `plan.md` T003 and T008.
**Reason**: `releaseStatus` works from releases alone (a signed request always has a release), so the signature-request list-all read is not needed.
**Impact**: T003 takes `(bookings, releases)`; T008 does not add a signature-request list.

### Amendment — 2026-12-18 (size guard)
**Changed**: none (process waiver).
**Reason**: T010 staged 495 changed lines; the user waived the 400-line size guard for the whole of F-23.
**Impact**: tasks of F-23 may exceed 400 changed lines; the review agent must not stop on size.
