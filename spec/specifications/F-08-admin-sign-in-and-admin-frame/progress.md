# Progress — Admin sign-in and admin frame (F-08)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-06 | Approved by the user: 49 criteria (45 auto, 4 device; 50 with AC-050 added at UX); decisions D1–D8; dependency F-03 (Verify blocked on Azure) overridden by the user |
| UX       | ✅ Complete | 2026-12-06 | Approved by the user with Claude's recommendations: 21 screens; usability review (2 major + 4 minor fixed) and visual review (1 major + 9 minor fixed); stories amended (AC-037, AC-050 added) |
| Plan     | ✅ Complete | 2026-12-06 | Approved by the user; 24 tasks; `next-auth` v4 approved |
| Build    | 🔄 In Progress | 2026-12-06 | 5 of 24 tasks committed |
| Verify   | ⏳ Pending  |      | Criteria coverage and the manual checklist |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | Record the F-08 sign-in and admin decisions | 0 blockers, 0 warnings, 2 suggestions fixed | 3112 passed (96 files) |
| T002 | Admin allow-list rule in core | 0 blockers, 0 warnings, 3 suggestions fixed | 3129 passed (97 files) |
| T003 | Policy rules: legal review at publish, discard a draft, next version | 0 blockers, 0 warnings, 2 suggestions fixed, 1 deferred | 3169 passed (97 files) |
| T004 | Policy repository: delete a draft, publish with the chosen legal review | 0 blockers, 0 warnings, 1 suggestion deferred | 3197 passed (97 files) |
| T005 | Admin read functions; publish with legal review; discard a draft (614 lines, accepted by the user) | 0 blockers, 0 warnings, 1 suggestion fixed | 3223 passed (98 files) |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T003 `source/packages/core/src/policy-versions.ts:125` (`versionNumbers`/`compareVersions`, F-07 code): numbers are compared as `Number`, so above 2^53 a `suggestNextVersion` result (computed with `BigInt`) can compare equal to its source and be refused as `version_not_greater`; outside T003's scope (F-07 rule) and not reachable with real version labels.
- T004 `source/packages/server/src/repositories/cosmos/policy-versions.ts:106` (`deleteDraft`): the point delete carries no `IfMatch` ETag, so a publish of the same version racing a discard (two admin tabs) could delete the just-published version; the publish batch has the same gap (F-07 code) and the plan asks for a plain point delete, so optimistic concurrency for both belongs in its own task.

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
