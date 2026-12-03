# Progress — Project scaffolding (F-01)

**Status: ✅ Complete (2026-12-03)**

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-03 | Approved by the user: 29 criteria (24 auto, 5 device); decisions D1–D4 |
| UX       | ➖ Not needed | 2026-12-03 | Developer tooling; the only page is a placeholder replaced by F-05 |
| Plan     | ✅ Complete | 2026-12-03 | Approved by the user; 9 tasks, 10 after the amendment; `package-lock.json` left out of the size guard |
| Build    | ✅ Complete | 2026-12-03 | 10 of 10 tasks committed |
| Verify   | ✅ Complete | 2026-12-03 | 24 auto criteria pass (136 tests); 5 device criteria passed (see checklist.md) |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | Toolchain recorded in architecture.md §5 | 1 warning, 2 suggestions fixed | n/a: docs only, check configured in T002 (approved by the user) |
| T002 | Workspace root, @wcs/core, five-step task-check.sh | 1 warning, 1 suggestion fixed | 1 passed (1 file) |
| T003 | @wcs/server and TypeScript configuration tests | 2 suggestions fixed | 17 passed (3 files) |
| T004 | Next.js shell for @wcs/web with the placeholder page | 2 warnings fixed | 23 passed (4 files) |
| T005 | Azure Functions v4 shell for @wcs/jobs | 2 suggestions fixed | 30 passed (5 files) |
| T006 | Workspace and format tests | 2 warnings, 2 suggestions fixed | 60 passed (7 files) |
| T007 | Module boundary and core purity lint rules (split by amendment) | 3 warnings fixed | 101 passed (8 files) |
| T008 | Local lint rule: client components never import server | 1 warning, 2 suggestions fixed | 117 passed (8 files) |
| T009 | Hardened task-check.sh with tests | 1 warning, 1 suggestion fixed | 136 passed (9 files) |
| T010 | TypeScript rules, setup docs, test locations | 2 warnings fixed | 136 passed (9 files) |

---

### Manual checklist (2026-12-03)

| Criterion | Result |
|---|---|
| AC-005 | PASS — fresh clone, `npm ci`, check passes (run by Claude) |
| AC-019 | PASS — confirmed by the user |
| AC-027 | PASS — accepted by the user |
| AC-028 | PASS — accepted by the user |
| AC-029 | PASS — accepted by the user |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

---

## Test Results

Verify run 2026-12-03 on `main` at `ac964f4`: `source/scripts/task-check.sh` exit 0 (type check, lint, format check, tests, build); `PASS — tests: 9 files, 136 passed`, 0 failed. Every test names F-01 and a criterion.

| Criterion | Tag | Covering tests | Result |
| --------- | --- | -------------- | ------ |
| AC-001 | auto | `source/scripts/test/workspace.test.ts` (5) | Pass |
| AC-002 | auto | `source/scripts/test/workspace.test.ts` (2) | Pass |
| AC-003 | auto | `source/scripts/test/workspace.test.ts` (4) | Pass |
| AC-004 | auto | `source/scripts/test/workspace.test.ts` (1) | Pass |
| AC-005 | device | checklist | Awaiting |
| AC-006 | auto | `source/scripts/test/typescript.test.ts` (6) | Pass |
| AC-007 | auto | `source/scripts/test/typescript.test.ts` (9) | Pass |
| AC-008 | auto | `source/scripts/test/typescript.test.ts` (6) | Pass |
| AC-009 | auto | `source/scripts/test/lint-boundaries.test.ts` (3) | Pass |
| AC-010 | auto | `source/scripts/test/lint-boundaries.test.ts` (13) | Pass |
| AC-011 | auto | `source/scripts/test/lint-boundaries.test.ts` (16) | Pass |
| AC-012 | auto | `source/scripts/test/lint-boundaries.test.ts` (16) | Pass |
| AC-013 | auto | `source/scripts/test/lint-boundaries.test.ts` (9) | Pass |
| AC-014 | auto | `source/scripts/test/format.test.ts` (6) | Pass |
| AC-015 | auto | smoke tests in `core`, `server`, `jobs` (3); `web` smoke test is named AC-016; all four run via `npm test` (AC-017 tests) | Pass |
| AC-016 | auto | `source/apps/web/test/page.test.tsx` (1) | Pass |
| AC-017 | auto | `source/scripts/test/workspace.test.ts` (5) | Pass |
| AC-018 | auto | `source/apps/web/test/page.test.tsx` (2); `next build` passed in the build step | Pass |
| AC-019 | device | checklist | Awaiting |
| AC-020 | auto | `source/apps/jobs/test/smoke.test.ts` (3) | Pass |
| AC-021 | auto | `source/scripts/test/workspace.test.ts` (7) | Pass |
| AC-022 | auto | `source/scripts/test/task-check.test.ts` (1) | Pass |
| AC-023 | auto | `source/scripts/test/task-check.test.ts` (5) | Pass |
| AC-024 | auto | `source/scripts/test/task-check.test.ts` (7) | Pass |
| AC-025 | auto | `source/scripts/test/task-check.test.ts` (1) | Pass |
| AC-026 | auto | `source/scripts/test/task-check.test.ts` (5) | Pass |
| AC-027 | device | checklist | Awaiting |
| AC-028 | device | checklist | Awaiting |
| AC-029 | device | checklist | Awaiting |

Scope of F-01 in `features.md` (workspaces, strict TypeScript, ESLint and Prettier, Vitest smoke tests, `task-check.sh`, `typescript.md`, setup lines) is covered by S1–S7 in `stories.md`. No gaps.

Manual checklist: `checklist.md`, 5 items (AC-005, AC-019, AC-027, AC-028, AC-029), awaiting the user's results.

---

## Amendments

### Amendment — 2026-12-03
**Changed**: `plan.md` — T007 split; the `"use client"` rule (AC-012) becomes the new T008; the old T008 and T009 become T009 and T010.
**Reason**: the staged T007 was 414 changed lines without the lock file, over the 400-line size guard. Split approved by the user.
**Impact**: Build has 10 tasks. T007 now covers AC-009, AC-010, AC-011, AC-013.

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```
