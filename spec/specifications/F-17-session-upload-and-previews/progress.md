# Progress — Session upload and watermarked previews (F-17)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-12 | Approved by the user: 47 criteria (45 auto, 2 device); decisions D1–D7 |
| UX       | ✅ Complete | 2026-12-12 | Approved by the user: 10 screens; usability review (4 findings fixed), visual review (5 findings fixed); AC-012, AC-016, AC-033 amended (Retry only where it can work) |
| Plan     | ✅ Complete | 2026-12-12 | Approved by the user; 21 tasks |
| Build    | 🔄 In Progress | 2026-12-12 | 20 of 21 tasks committed |
| Verify   | ⏳ Pending  |      | Criteria coverage and the manual checklist |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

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

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T007 `source/packages/server/assets/watermark.svg`, `watermark-tile.svg`: the name text uses Fraunces/Nunito with Georgia/Arial fallbacks, drawn by the system fonts of the host; the test passes on the mark shape alone, so a host with no fonts could render the preview without the name. Check on the Azure jobs host in Verify (device check); converting the text to paths would need the font files.
- T015 `source/apps/web/lib/photo-upload.ts` (put): the browser PUTs go cross-origin to the blob endpoint, so the storage account CORS rule must allow methods PUT, headers `Content-Type` and `x-ms-blob-content-type`, and origin = site; no CORS rule exists in `infra` yet. Add it in the infra task or Verify (device check). Also: a zero-byte file would send an empty block list; the server start step should refuse size 0.
- T017 `photo-list.tsx` (screen 03): the "Preview 2000 × 1333 px · 412 KB" line is not shown; the read has no preview dimensions. Approved screen kept; the row shows the file size. Revisit if the user wants the line (a read change).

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

### Amendment — 2026-12-12 (HEIC)
**Changed**: `stories.md` (D3, AC-009, AC-022, out of scope), `plan.md` (T002 wording), the screens (file names and the accepted-types text), `architecture.md` decision 44, and the T002 code (`isAcceptedPhotoFile`) and its test.
**Reason**: found during T007: the prebuilt `sharp` (libheif 1.23.7) cannot decode HEVC, so HEIC photos would fail their preview. The user chose to drop HEIC (option 1); the photographer exports to JPEG; HEIC can come later as its own feature.
**Impact**: no task re-runs; the change is staged with T007.
