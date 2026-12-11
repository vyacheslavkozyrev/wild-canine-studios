# Progress — Session rules and photo release (F-15)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-10 | Approved by the user: 46 criteria (43 auto, 3 device); decisions D1–D8 |
| UX       | ✅ Complete | 2026-12-10 | Approved by the user with Claude's recommendations: 16 screens; usability review (6 findings fixed) and visual review (7 findings fixed) |
| Plan     | ✅ Complete | 2026-12-10 | Approved by the user; 27 tasks |
| Build    | 🔄 In Progress | 2026-12-10 | 5 of 27 tasks committed |
| Verify   | ⏳ Pending  |      | Criteria coverage and the manual checklist |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None._

_While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | Record the F-15 decisions (architecture §3, §5, decision 41) | 1 suggestion fixed | 214 files, 5772 passed |
| T002 | Release documents, choice in force and written-change validation | 1 warning fixed | 215 files, 5794 passed |
| T003 | The release section of the session request schema | no findings | 216 files, 5832 passed |
| T004 | Building the release records and the signing link rule | no findings (size guard waived, A1) | 217 files, 5852 passed |
| T005 | The content of a signed copy | 1 suggestion fixed | 218 files, 5863 passed |

---

## Amendments

- **A1 (2026-12-11, T004):** the staged diff is 458 lines, over the 400-line guard. The user chose to waive the guard for T004 rather than split it. The plan's path `booking-request-build.ts` is corrected to `booking-request.ts` (where `buildRequestedBooking` lives) and `buildSignatureRequests` takes a fourth argument `now`. T004 also adds the error code `link_closed`.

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
