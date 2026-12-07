# Progress — Portfolio (F-10)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-07 | Approved by the user: 38 criteria (35 auto, 3 device); decisions D1–D9; AC-037 (Azure) waits for the first deployment |
| UX       | ✅ Complete | 2026-12-07 | Approved by the user: 19 screens; usability review (2 minor fixed) and visual review (3 major + 3 minor fixed); fixed filter list kept, managed filters become F-31 |
| Plan     | ✅ Complete | 2026-12-07 | Approved by the user; 22 tasks; `sharp` approved |
| Build    | ✅ Complete | 2026-12-07 | 22 of 22 tasks committed |
| Verify   | ✅ Complete | 2026-12-07 | 35 of 35 auto criteria pass (146 files, 4424 tests); manual AC-017 and AC-036 confirmed by the user; AC-037 deferred by the user until the first Azure deployment |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | Decision 33 and `sharp` recorded in architecture.md | 0 findings | 127 files, 4134 passed |
| T002 | Photo document: filters, caption, image version, source booking | 0 findings | 127 files, 4147 passed |
| T003 | Upload rules and the public selection | 0 findings | 128 files, 4185 passed |
| T004 | Image processing with sharp | 1 warning fixed | 129 files, 4193 passed |
| T005 | Image store: memory and folder implementations, factory | 1 suggestion fixed | 130 files, 4207 passed |
| T006 | Blob implementation of the image store | 1 warning fixed | 131 files, 4220 passed |
| T007 | Reads and changes of the portfolio records | 1 warning fixed | 132 files, 4246 passed |
| T008 | Add and delete a portfolio photo, with repository delete | 2 warnings, 1 suggestion fixed | 133 files, 4263 passed |
| T009 | Public image read and seed of the launch photos | 2 suggestions fixed | 135 files, 4275 passed |
| T010 | The portfolio image route | 1 suggestion fixed | 136 files, 4285 passed |
| T011 | Photos reach pages by the image route | 0 findings | 137 files, 4290 passed |
| T012 | Remove imagePath and the public portfolio files | 1 suggestion fixed | 137 files, 4282 passed |
| T013 | The public Portfolio page | 3 suggestions fixed | 138 files, 4297 passed |
| T014 | The larger view | 1 suggestion fixed | 139 files, 4304 passed |
| T015 | Admin portfolio routes | 1 warning fixed | 140 files, 4322 passed |
| T016 | Admin portfolio list and the admin image route | 0 findings | 142 files, 4353 passed |
| T017 | Move up and Move down in the admin list | 0 findings | 143 files, 4362 passed |
| T018 | Add a photo (admin form and page) | 0 findings | 144 files, 4380 passed |
| T019 | Edit a photo | 1 suggestion fixed | 145 files, 4404 passed |
| T020 | Delete a photo | 2 blockers and 1 suggestion fixed (confirmation text; client-module constants, also in services) | 146 files, 4419 passed |
| T021 | PORTFOLIO_BLOB_ENDPOINT for the web app; seed sign-in for the image store | 1 warning fixed (seed sign-in with the Azure CLI) | 146 files, 4421 passed |
| T022 | Documentation of the portfolio behaviour and the manual checklist | 0 findings | 146 files, 4421 passed |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

---

## Test Results

_Criteria coverage matrix and manual checklist outcome._

Verify run 2026-12-07: `task-check.sh` PASS, 146 files, 4424 tests passed (after the fixes found in the manual run: the add form layout and the edit page's raw labels).

| Criteria | Result |
| -------- | ------ |
| AC-001 to AC-016, AC-018 to AC-035, AC-038 `[auto]` | Each is named by at least one passing test (`F-10 AC-0nn`); no gap |
| AC-017 `[device]` | Passed, confirmed by the user 2026-12-07 |
| AC-036 `[device]` | Passed, confirmed by the user 2026-12-07 (after fixing the add form layout and the edit page's labels) |
| AC-037 `[device]` | Deferred by the user until the first Azure deployment (as F-07 AC-030, F-08 AC-048) |

Scope in `features.md` is covered by the criteria (traceability table in `stories.md`).

---

## Amendments

### Amendment — 2026-12-07 (admin image route)
**Changed**: `plan.md` T016 (and T019's preview)
**Reason**: the public image route answers 404 for an unpublished photo (AC-008), so the admin list's thumbnails and the edit page's preview of a "Not published" photo would not load. T016 gains an admin image route `GET /api/admin/portfolio/<id>/image/<size>?v=<version>` behind `withAdminRoute` (no cache sharing: `Cache-Control: private, no-store`), served by an admin form of the image reader that does not require the photo to be published; the admin list and the edit preview use it.
**Impact**: T016 grows; T019 uses the same route for its preview; AC-008 unchanged for the public route.

### Amendment — 2026-12-07
**Changed**: `plan.md` T008, T009, T010 (file paths and names)
**Reason**: the decision 30 lint rule lets only `content/` and `seed/` import repositories, so the add/delete functions and the image reader live in `server/src/content/` (`portfolio-changes.ts`, `portfolio-image.ts`) and the reader is the factory `createPortfolioImageReader(repositories, store)`; the seed's asset reader is its own file (`seed/photo-assets.ts`) because `next build` could not bundle `seed/photos/` through the package entry.
**Impact**: none; T010 wraps the reader factory.

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```
