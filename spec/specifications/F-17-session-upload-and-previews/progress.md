# Progress — Session upload and watermarked previews (F-17)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-12 | Approved by the user: 47 criteria (45 auto, 2 device); decisions D1–D7 |
| UX       | ✅ Complete | 2026-12-12 | Approved by the user: 10 screens; usability review (4 findings fixed), visual review (5 findings fixed); AC-012, AC-016, AC-033 amended (Retry only where it can work) |
| Plan     | ✅ Complete | 2026-12-12 | Approved by the user; 21 tasks |
| Build    | ✅ Complete | 2026-12-12 | 22 of 22 tasks committed (T022 from the Verify amendment) |
| Verify   | ✅ Complete | 2026-12-14 | 45 `[auto]` criteria covered by tests; local Azurite walkthrough passed (AC-047); AC-017 and AC-029 deferred to F-32 by the owner |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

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
| T007 | watermark artwork and the sharp preview image; HEIC dropped from accepted types | 1 suggestion deferred (fonts on the jobs host) | 6779 passed |
| T008 | preview job function: idempotent, retry and failure codes, ids-only logs | 1 suggestion fixed | 6790 passed |
| T009 | start, restart and complete an upload: SAS per file, size check, queue once, first-upload booking move | 1 warning, 1 suggestion fixed | 6813 passed |
| T010 | retry a failed preview and remove a photo while unpublished | clean | 6827 passed |
| T011 | admin read function for a session's photos: header, due date, counts, paged rows with reason codes | texts moved to codes (web maps them to admin.en.json) | 6846 passed |
| T012 | photo-preview queue trigger in the jobs app; host maxDequeueCount 3 | 1 suggestion fixed | 6866 passed |
| T013 | admin photo routes: start, complete, restart, retry preview, remove, admin-only preview image | clean | 6885 passed |
| T014 | Photos page: header, due badge, state notices, links from the booking page and Sessions, admin texts | 2 warnings fixed (header on unavailable screens, delivery note) | 6905 passed |
| T015 | browser upload engine: 3 at a time, 4 MiB blocks, progress, retries | 1 warning, 1 suggestion fixed; CORS and zero-byte file deferred to T020 and T016 | 6917 passed |
| T016 | upload area: drop area, skipped-files notice, summary, progress rows with Retry and Remove | 1 warning fixed (Remove on rows being sent, with abort) | 6929 passed |
| T017 | photo list: states in words, thumbnails, paging, refresh while working, retry preview, removal-failed banner | 2 warnings, 1 suggestion fixed; preview size line deferred | 6945 passed |
| T018 | remove confirmation dialog and the read-only list after publishing | 1 warning fixed (unreachable message keys) | 6956 passed |
| T019 | phone layout of the Photos page and its responsive tests | 1 warning fixed (state pill placement) | 6974 passed |
| T020 | infra: photo-previews queue and poison queue, blob CORS for the site origin, web and jobs settings | 1 suggestion fixed (README section); CORS works from the custom domain only | 6976 passed |
| T021 | setup notes, env example, manual checklist; originals container created on first use against Azurite | 2 warnings, 1 suggestion fixed | 6978 passed |
| T022 | repository-level tests for the layers (AC-045) and the documents (AC-046) | 3 warnings fixed (brittle checks) | 6988 passed |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T007 `source/packages/server/assets/watermark.svg`, `watermark-tile.svg`: the name text uses Fraunces/Nunito with Georgia/Arial fallbacks, drawn by the system fonts of the host; the test passes on the mark shape alone, so a host with no fonts could render the preview without the name. Check on the Azure jobs host in Verify (device check); converting the text to paths would need the font files.
- T015 `source/apps/web/lib/photo-upload.ts` (put): the browser PUTs go cross-origin to the blob endpoint, so the storage account CORS rule must allow methods PUT, headers `Content-Type` and `x-ms-blob-content-type`, and origin = site; no CORS rule exists in `infra` yet. Add it in the infra task or Verify (device check). Also: a zero-byte file would send an empty block list; the server start step should refuse size 0.
- T017 `photo-list.tsx` (screen 03): the "Preview 2000 × 1333 px · 412 KB" line is not shown; the read has no preview dimensions. Approved screen kept; the row shows the file size. Revisit if the user wants the line (a read change).

---

## Test Results

_Criteria coverage matrix and manual checklist outcome._

**Run 2026-12-12 (after T022)**: `source/scripts/task-check.sh` PASS, 279 files, 6988 tests passed.

| Criterion | Covering tests |
|---|---|
| AC-001 | admin-photos-page.test.tsx, photo-read.test.ts |
| AC-002 | photo-read.test.ts, photo-rules.test.ts |
| AC-003 | admin-photos-page.test.tsx, photo-read.test.ts, photo-rules.test.ts |
| AC-004 | admin-photo-routes.test.ts, admin-photos-page.test.tsx, photo-read.test.ts, photo-rules.test.ts, photo-upload.test.ts |
| AC-005 | admin-photo-routes.test.ts |
| AC-006 | admin-photos-page.test.tsx, photos-responsive.test.tsx |
| AC-007 | admin-photo-routes.test.ts, original-store.test.ts, photo-upload.test.ts |
| AC-008 | photo-documents.test.ts, photo-repositories.ts, repositories-release.test.ts |
| AC-009 | photo-documents.test.ts, photo-upload.test.ts, upload-area.test.tsx |
| AC-010 | photo-upload.test.ts |
| AC-011 | photo-upload.test.ts, upload-area.test.tsx |
| AC-012 | admin-photo-routes.test.ts, photo-upload.test.ts, upload-area.test.tsx |
| AC-013 | admin-photo-routes.test.ts, original-store.test.ts, photo-upload.test.ts |
| AC-014 | photo-rules.test.ts, photo-upload.test.ts |
| AC-015 | photo-upload.test.ts, preview-store.test.ts |
| AC-016 | photo-read.test.ts, photo-rules.test.ts |
| AC-017 | device: deferred to F-32 (`checklist.md`) |
| AC-018 | render-preview.test.ts |
| AC-019 | render-preview.test.ts |
| AC-020 | render-preview.test.ts |
| AC-021 | built-entry.test.ts, render-preview.test.ts |
| AC-022 | render-preview.test.ts |
| AC-023 | built-entry.test.ts, make-preview.test.ts, photo-preview.test.ts |
| AC-024 | make-preview.test.ts, photo-repositories.ts, repositories-release.test.ts |
| AC-025 | make-preview.test.ts, photo-preview.test.ts |
| AC-026 | make-preview.test.ts |
| AC-027 | original-store.test.ts, preview-store.test.ts |
| AC-028 | storage.test.ts |
| AC-029 | device: deferred to F-32 (`checklist.md`) |
| AC-030 | photo-documents.test.ts, photo-list.test.tsx, photo-read.test.ts |
| AC-031 | admin-photo-routes.test.ts, photo-read.test.ts, preview-store.test.ts |
| AC-032 | photo-list.test.tsx |
| AC-033 | admin-photo-routes.test.ts, photo-change.test.ts, photo-list.test.tsx, photo-rules.test.ts |
| AC-034 | photo-read.test.ts |
| AC-035 | admin-photo-routes.test.ts, photo-list.test.tsx, photo-read.test.ts, photo-repositories.ts |
| AC-036 | photos-responsive.test.tsx |
| AC-037 | photo-upload.test.ts, remove-dialog.test.tsx, upload-area.test.tsx |
| AC-038 | photo-change.test.ts |
| AC-039 | photo-change.test.ts, photo-list.test.tsx |
| AC-040 | make-preview.test.ts, photo-change.test.ts |
| AC-041 | admin-photo-routes.test.ts, admin-photos-page.test.tsx, photo-change.test.ts, photo-read.test.ts, photo-rules.test.ts, remove-dialog.test.tsx |
| AC-042 | photo-rules.test.ts |
| AC-043 | admin-photo-routes.test.ts, remove-dialog.test.tsx |
| AC-044 | photo-change.test.ts, photo-upload.test.ts |
| AC-045 | f17-layers-and-docs.test.ts |
| AC-046 | f17-layers-and-docs.test.ts |
| AC-047 | admin-photos-page.test.tsx, original-store.test.ts, preview-store.test.ts; local Azurite walkthrough passed 2026-12-14 (`checklist.md`) |

**Manual**: the local Azurite walkthrough passed on 2026-12-14. **Deferred to F-32** (the owner's decision, 2026-12-14): AC-017 (about 50 originals including one over 100 MB, with a network drop and Retry) and AC-029 (the watermark on a light, a dark and a portrait photo, and the studio name's lettering on the Azure jobs host); both need the deployed site on the custom domain. The checks are listed in `F-32-production-deployment/checklist.md`.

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

### Amendment — 2026-12-12 (HEIC)
**Changed**: `stories.md` (D3, AC-009, AC-022, out of scope), `plan.md` (T002 wording), the screens (file names and the accepted-types text), `architecture.md` decision 44, and the T002 code (`isAcceptedPhotoFile`) and its test.
**Reason**: found during T007: the prebuilt `sharp` (libheif 1.23.7) cannot decode HEVC, so HEIC photos would fail their preview. The user chose to drop HEIC (option 1); the photographer exports to JPEG; HEIC can come later as its own feature.
**Impact**: no task re-runs; the change is staged with T007.

### Amendment — 2026-12-12 (Verify gaps)
**Changed**: `plan.md` (new task T022).
**Reason**: Verify found no test naming AC-045 (layers) and AC-046 (documents); both are `[auto]`.
**Impact**: Build goes back to in progress, 21 of 22 tasks committed; T022 adds the two tests, then Verify runs again.

### Amendment — 2026-12-14 (Verify, deferral)
**Changed**: this file and `checklist.md` (results); `F-32-production-deployment/checklist.md` (a new part with AC-017 and AC-029 of F-17).
**Reason**: AC-017 and AC-029 need the Azure deployment, which F-32 delivers. The owner asked to mark F-17 complete and verify both once F-32 is deployed (as F-03 did with its Azure checks).
**Impact**: F-17 is complete with those two `[device]` criteria open in F-32. The unresolved items stay with them: the name lettering on the jobs host (Deferred Findings, T007), blob CORS only from the custom domain, and the preview size line of screen 03, which is not shown because the read has no dimensions.
