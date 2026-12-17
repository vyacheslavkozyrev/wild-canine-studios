# Progress — Delivery (F-20)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-15 | 46 criteria (42 auto, 4 device) |
| UX       | ✅ Complete | 2026-12-15 | Approved by the user |
| Plan     | ✅ Complete | 2026-12-15 | Approved by the user |
| Build    | ✅ Complete |      | 20 of 20 tasks committed |
| Verify   | ✅ Complete | 2026-12-17 | 42 auto covered by tests; 4 device checks passed; AC-034 amended |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | Record F-20 decisions in architecture.md | 0 findings | 316 files, 7477 passed |
| T002 | Core delivery rules | 0 findings | 317 files, 7518 passed |
| T003 | Order delivery part and transitions | 1 suggestion fixed | 317 files, 7531 passed |
| T004 | Delivery store (interface, memory, Blob adapter) | 2 warnings fixed | 318 files, 7564 passed |
| T005 | Zip queue sender | 0 findings | 319 files, 7577 passed |
| T006 | Zip build (fflate, store-only, streaming) and zip size on the order | 0 findings | 320 files, 7589 passed |
| T007 | Delivery email and seeded texts | 1 suggestion fixed | 321 files, 7602 passed |
| T008 | Delivery in the shared paid path (zip queue and email) | 1 blocker fixed (stuck zip) | 321 files, 7607 passed |
| T009 | Client download functions and delivery in the gallery view | 0 findings | 322 files, 7625 passed |
| T010 | Admin delivery functions (read, rebuild zip, resend email) | 1 suggestion fixed | 323 files, 7640 passed |
| T011 | The delivery-zip queue job | 0 findings | 324 files, 7655 passed |
| T012 | Infra: delivery-zip queues, settings and runbook | 2 warnings fixed; AC-034 role scope deferred to Verify | 325 files, 7658 passed |
| T013 | Download and admin delivery routes | 1 warning fixed (photo_missing code) | 326 files, 7675 passed |
| T014 | Delivered grid and Download buttons | 1 suggestion fixed | 327 files, 7687 passed |
| T015 | Download all card and closed state | 1 warning fixed | 328 files, 7700 passed |
| T016 | Admin delivery panel | 1 warning fixed | 329 files, 7710 passed |
| T017 | Setup notes and manual checklist | 1 suggestion fixed | 329 files, 7710 passed |
| T018 | Delivery layer tests | 1 blocker fixed (purity covered the wrong core files) | 330 files, 7718 passed |
| T019 | Build the zip from state none; notice for an unstarted zip | 1 suggestion fixed | 330 files, 7721 passed |
| T020 | Fix the zip upload crash (Buffer pieces for the Azure SDK) | 1 suggestion fixed | 330 files, 7723 passed |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T012, `infra/modules/storage.bicep` and `infra/README.md` "Delivery (F-20)": AC-034 says the zip job's identity has read on `originals` and write on `deliveries` only. Not met by roles: T012 added no role assignments; both identities keep the account-wide Storage Blob Data Contributor and queue roles of F-15/F-17, which cover both containers. Narrowing would change earlier features. The code only reads `originals` and writes `deliveries`, and the runbook and test say the roles are account-wide. Resolved at Verify 2026-12-17: the owner accepted the account-wide roles and AC-034 was amended.

---

## Test Results

_Criteria coverage matrix and manual checklist outcome._

Verify run 2026-12-15: `source/scripts/task-check.sh` PASS, 330 files, 7718 tests passed; type check, lint, format and build clean.

- AC-001 to AC-046 `[auto]` (42 criteria): each is named by at least one passing test (`F-20 AC-0xx` in `source/{apps,packages,scripts}/**/test`), searched per criterion. Several tests name more than one criterion (AC-026 and AC-030 in `packages/server/test/delivery-email.test.ts`; AC-033 in `packages/core/test/delivery-rules.test.ts` and `delivery-download.test.ts`; AC-038 and AC-040 in `apps/web/test/gallery-delivered.test.tsx`).
- AC-034 RESOLVED (owner accepted account-wide roles; wording amended 2026-12-17): tests pass (`scripts/test/infra-delivery.test.ts`, `delivery-layers.test.ts`) but they check the runbook text and private containers only. The "zip job identity has read on `originals` and write on `deliveries` only" clause is not met: both identities keep account-wide Storage Blob Data Contributor (see Deferred Findings). 
- AC-031, AC-036, AC-042, AC-043 `[device]`: in `checklist.md` (written in T017, covers all four, results empty).
- Feature scope in `features.md` F-20 is covered (Requirement Coverage table).

Verify complete 2026-12-17: AC-031, AC-036, AC-042 and AC-043 passed (owner). The zip builds and downloads on the owner's machine (reported 2026-12-17).

---

## Amendments

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```

### Amendment — 2026-12-15
**Changed**: none in the documents; the 400-line size guard of the pipeline is waived for T004 and for every task of F-20.
**Reason**: the owner asked for it after T004 (delivery store, 763 changed lines) hit the guard.
**Impact**: none; review and commit proceed as usual, and tasks are not split for size.

### Amendment — 2026-12-15 (T019)
**Changed**: `stories.md` AC-023 (the admin can build the zip when its state is `none` or `failed`, not only `failed`) and the D5 text; `plan.md` T019.
**Reason**: during Verify the owner's paid order had zip state `none` (history: paid, delivery_email_sent, no zip_queued); the button was disabled and the gallery showed no Download all card, so there was no way to get the zip.
**Impact**: one new task T019 (Build re-opens: 19 tasks); Verify re-runs after it. Screens 01/09 keep their layout; the disabled reason text and a `none` notice are new wording only.

### Amendment — 2026-12-15 (T020)
**Changed**: `plan.md` T020.
**Reason**: the owner's jobs log showed `TypeError: source.copy is not a function` from the Azure storage SDK when the zip job uploaded the zip: the store passed `Uint8Array` pieces where the SDK needs `Buffer`, and the error was thrown inside the SDK's stream handling, so it crashed the worker. T004's tests used a fake blob client and never touched the SDK.
**Impact**: one new task T020; Verify re-runs after it.


### Amendment — 2026-12-17 (AC-034)
**Changed**: `stories.md` AC-034 and AC-045: the zip job's least-privilege clause is replaced by "reads only `originals`, writes only `deliveries` in code; roles stay account-wide".
**Reason**: the owner accepted the account-wide storage roles of F-15 and F-17; narrowing would change earlier features.
**Impact**: none; the tests already match the new wording.
