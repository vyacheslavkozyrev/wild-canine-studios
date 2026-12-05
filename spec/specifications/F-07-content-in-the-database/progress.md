# Progress — Content in the database (F-07)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-05 | Approved by the user: 32 criteria (29 auto, 3 device); decisions D1–D7; dependency F-03 (Verify blocked on Azure) overridden by the user |
| UX       | ➖ Not needed | 2026-12-05 | No new screens: the F-06 pages keep their look; editing screens are F-08 |
| Plan     | ✅ Complete | 2026-12-05 | Approved by the user; 23 tasks; `@azure/cosmos` and `@azure/identity` approved; AC-020 amended (status 500) |
| Build    | 🔄 In Progress | 2026-12-05 | 6 of 23 tasks committed |
| Verify   | ⏳ Pending  |      | Criteria coverage and the manual checklist |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | F-07 decisions recorded in `architecture.md` §5 and decision 30 | 0 findings | 2479 passed (81 files) |
| T002 | Studio settings and page text document schemas in `core` | 0 blockers, 0 warnings; 1 suggestion deferred to T008 | 2543 passed (82 files) |
| T003 | Policy version schema and draft/publish/retire rules in `core` (692 lines, accepted by the user) | 0 blockers, 2 warnings and 1 suggestion fixed; 1 suggestion deferred to T004 | 2629 passed (83 files) |
| T004 | Service, pricing settings and portfolio photo documents; shared schema helpers | 0 blockers, 0 warnings, 2 suggestions fixed | 2691 passed (84 files) |
| T005 | Repository interfaces, in-memory repositories and contract suites for the five simple types (474 lines, accepted by the user) | 1 warning and 3 suggestions fixed | 2717 passed (85 files) |
| T006 | Policy version repository: interface, in-memory implementation, contract suite | 2 warnings and 1 suggestion fixed | 2732 passed (85 files) |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T002 `source/packages/core/src/content-documents.ts:91` (`closedObject`): the strict studio settings schema refuses Cosmos DB's system properties (`_rid`, `_self`, `_etag`, `_attachments`, `_ts`) as `unknown_field`, so a document read back from Cosmos DB would fail the check. Not changed in `core` (storage metadata is the adapter's concern); T008 must strip those properties before calling `validateStudioSettingsDocument`, and its fake container should return them.

---

- T012 (from T004): `validateServiceDocument` checks the shape only; the change function that saves a service must also call `validateService(input, settings)` (the price covers the deposit).
- T013 (from T002): the studio settings schema refuses unknown fields; `SERVICE_AREA.travelFeeCents` is not part of the document and must be left out of the seed document.

- T003 `source/packages/core/src/policy-versions.ts:75-92` (`missingOr`, `text`, `markdown`, `time`): the same schema helpers are written again in `content-documents.ts`. Not moved now: sharing them means a new internal module outside T003's planned files (exporting them from `content-documents.ts` would add them to `core`'s public API); T004 needs them too, so extract them there into one module not exported from `index.ts`. **Done in T004** (`core/src/document-schema.ts`).

---

## Test Results

_Criteria coverage matrix and manual checklist outcome._

---

## Amendments

### Amendment — 2026-12-05
**Changed**: `stories.md` AC-020 and D5
**Reason**: Next.js 16 gives a page no way to choose its HTTP status when rendering fails; its error boundary answers 500. Approved by the user with the plan.
**Impact**: AC-020 now requires status 500 (not cached) for a page; the API routes keep 503 (AC-022). No task changes.

### Amendment — 2026-12-05 (T003 size)
**Changed**: size guard for T003 only
**Reason**: T003's staged change is 692 lines (421 of them table-driven tests) against the 400-line guard; the user accepted it as one task instead of splitting.
**Impact**: none; T003 is reviewed and committed as one task.

### Amendment — 2026-12-05 (T005 size)
**Changed**: size guard for T005 only
**Reason**: review added two tests (samples valid by their schemas, ordering ties), taking T005 from 391 to 474 lines; the user accepted it as one task.
**Impact**: none.

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```
