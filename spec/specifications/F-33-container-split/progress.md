# Progress — One container per entity (F-33)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-10 | Approved by the user: 17 criteria (15 auto, 2 device); decisions D1–D7 |
| UX       | ➖ Not needed | 2026-12-10 | Infrastructure and data layout only; no screens |
| Plan     | ✅ Complete | 2026-12-10 | Approved by the user; 5 tasks |
| Build    | ✅ Complete | 2026-12-10 | 5 of 5 tasks committed |
| Verify   | ✅ Complete | 2026-12-10 | 17 criteria verified (15 auto, 2 manual confirmed by the user) |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | Record the F-33 decisions (architecture §3, §4, decision 40) | no findings | 209 files, 5741 passed |
| T002 | Container map and Cosmos repositories | 1 warning fixed (ensureContainers test) | 211 files, 5761 passed |
| T003 | Seed and leftovers | 3 suggestions fixed | 213 files, 5767 passed |
| T004 | Bicep: the seven containers | no findings | 214 files, 5770 passed |
| T005 | Runbook, setup and checklist | 1 suggestion fixed (F-14 checklist named `catalog`) | 214 files, 5772 passed |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

---

## Test Results

_Run 2026-12-10: `source/scripts/task-check.sh` PASS — 214 files, 5772 tests passed (type check, lint, format, build included)._

| Criterion | Tag | Covering tests | Result |
| --- | --- | --- | --- |
| AC-001 | auto | `packages/server/test/cosmos-containers.test.ts`, `cosmos-ensure-containers.test.ts` | pass |
| AC-002 | auto | `packages/server/test/cosmos-containers.test.ts` | pass |
| AC-003 | auto | `packages/server/test/cosmos-containers.test.ts` | pass |
| AC-004 | auto | `cosmos-containers.test.ts`, `repositories-cosmos-policies.test.ts` | pass |
| AC-005 | auto | `packages/server/test/cosmos-containers.test.ts` | pass |
| AC-006 | auto | `packages/server/test/repositories-cosmos.test.ts` | pass |
| AC-007 | auto | `scripts/test/infra/containers-match.test.ts`, `infra/cosmos.test.ts` | pass |
| AC-008 | auto | `scripts/test/infra/containers-match.test.ts` | pass |
| AC-009 | auto | `scripts/test/infra/containers-match.test.ts` | pass |
| AC-010 | auto | `packages/server/test/seed-containers.test.ts` | pass |
| AC-011 | auto | `packages/server/test/no-catalog-container.test.ts` | pass |
| AC-012 | device | `checklist.md` | pass (user, 2026-12-10) |
| AC-013 | auto | no test names it; it is the whole suite passing (214 files, 5772 tests) with only container-naming tests changed | pass (suite-level, no named test) |
| AC-014 | device | `checklist.md` | pass (user, 2026-12-10) |
| AC-015 | auto | `scripts/test/documents.test.ts` | pass |
| AC-016 | auto | `scripts/test/documents.test.ts` | pass |
| AC-017 | auto | `packages/server/test/no-catalog-container.test.ts` (test "F-33 AC-011 AC-017") | pass |

Manual checklist: `checklist.md`, AC-012 and AC-014 both Pass (user, 2026-12-10).

---

## Amendments

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```

### Amendment — 2026-12-10
**Changed**: none; the 400-line size guard is waived for F-33 (the user's instruction: "waive the size rule for F-33 too"), as it was for F-14.
**Reason**: T002 changed 410 lines (232 of them the new `cosmos-containers.test.ts`), 10 over the guard; the pieces are tied together.
**Impact**: T002 goes to review as one task; the plan stays at 5 tasks. Applies to every task of F-33.
