# Progress — Session upload and watermarked previews (F-17)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-12 | Approved by the user: 47 criteria (45 auto, 2 device); decisions D1–D7 |
| UX       | ✅ Complete | 2026-12-12 | Approved by the user: 10 screens; usability review (4 findings fixed), visual review (5 findings fixed); AC-012, AC-016, AC-033 amended (Retry only where it can work) |
| Plan     | ✅ Complete | 2026-12-12 | Approved by the user; 21 tasks |
| Build    | 🔄 In Progress | 2026-12-12 | 6 of 21 tasks committed |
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
| T001 | Record the F-17 decisions in architecture.md (decision 44) | clean | 6640 passed |
| T002 | photo document, states, accepted types and blob names in core | 1 warning, 1 suggestion fixed | 6666 passed |
| T003 | upload and remove rules, stale upload, due status, first-upload step in core | 1 suggestion fixed | 6711 passed |
| T004 | photo repository, in-memory and Cosmos DB, with contract tests | plan test path corrected | 6725 passed |
| T005 | original store: write-only upload SAS, stat, read, delete, memory and Blob adapters | clean (one earlier flaky test noted by the reviewer) | 6743 passed |
| T006 | preview store and preview queue with fakes and Blob and Storage Queue adapters | clean | 6771 passed |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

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

### Amendment — 2026-12-12
**Changed**: this file only; `plan.md` is unchanged.
**Reason**: T004 (the photo repository) staged 407 changed lines (403 of code and tests), over the 400-line size guard; it is one purpose and does not split cleanly.
**Impact**: the user waived the 400-line size guard for the whole of F-17 (2026-12-12). Tasks stay small as far as possible; review and the checks still apply to every task. No task re-runs.
