# Progress — Delivery (F-20)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-15 | 46 criteria (42 auto, 4 device) |
| UX       | ✅ Complete | 2026-12-15 | Approved by the user |
| Plan     | ✅ Complete | 2026-12-15 | Approved by the user |
| Build    | 🔄 In Progress |      | 14 of 18 tasks committed |
| Verify   | ⏳ Pending  |      | Criteria coverage and the manual checklist |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

_While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

_While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

_While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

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

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T012, `infra/modules/storage.bicep` and `infra/README.md` "Delivery (F-20)": AC-034 says the zip job's identity has read on `originals` and write on `deliveries` only. Not met by roles: T012 added no role assignments; both identities keep the account-wide Storage Blob Data Contributor and queue roles of F-15/F-17, which cover both containers. Narrowing would change earlier features. The code only reads `originals` and writes `deliveries`, and the runbook and test say the roles are account-wide. Needs an owner decision at Verify (accept as is, or narrow roles in a separate task). Counts as unresolved for AC-034.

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

### Amendment — 2026-12-15
**Changed**: none in the documents; the 400-line size guard of the pipeline is waived for T004 and for every task of F-20.
**Reason**: the owner asked for it after T004 (delivery store, 763 changed lines) hit the guard.
**Impact**: none; review and commit proceed as usual, and tasks are not split for size.
