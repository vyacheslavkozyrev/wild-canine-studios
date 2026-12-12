# Progress — Session rules and photo release (F-15)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-10 | Approved by the user: 46 criteria (43 auto, 3 device); decisions D1–D8 |
| UX       | ✅ Complete | 2026-12-10 | Approved by the user with Claude's recommendations: 16 screens; usability review (6 findings fixed) and visual review (7 findings fixed) |
| Plan     | ✅ Complete | 2026-12-10 | Approved by the user; 27 tasks (30 after amendments A1–A4) |
| Build    | ✅ Complete | 2026-12-10 | 30 of 30 tasks committed |
| Verify   | ✅ Complete | 2026-12-11 | 43 of 43 [auto] criteria covered. The [device] checks AC-044 to AC-046 were NOT confirmed: closed at the user's request. Run on a real device: the queue, the job, the PDF copy and the admin resend; the email send was rejected (the email domain was not yet verified). **To do: verify the email delivery of the copies and the signing links once the domain is verified and linked** |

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
| T006 | Repositories for releases and signature requests | 1 round, 0 blockers, 1 suggestion deferred | 219 files, 5895 passed |
| T007 | Signing tokens and the published texts | 1 round, 0 blockers, 1 suggestion fixed | 220 files, 5907 passed |
| T008 | The release copy queue | 1 round, 0 blockers, 1 warning fixed | 221 files, 5924 passed |
| T009 | The agreement store | 1 round, 0 blockers, 3 warnings and 1 suggestion fixed | 222 files, 5944 passed |
| T010 | The signed copy PDF | 1 round, 0 blockers, 1 warning fixed, Unicode font deferred | 223 files, 5951 passed |
| T011 | Delivering the signed copy | 1 round, 0 blockers, 1 suggestion fixed | 224 files, 5965 passed |
| T012 | Storing the request with its releases and rollback | 1 round, 0 blockers, 2 warnings fixed | 225 files, 5986 passed |
| T013 | Signing emails to the adults and the receipt data | 1 round, 0 blockers, 1 suggestion fixed | 226 files, 5992 passed |
| T014 | Email texts and the release-signed-notice message | 1 round, 1 blocker and 1 suggestion fixed, stored-template reseed deferred | 226 files, 6005 passed |
| T015 | The signing functions for other adults | 1 round, 0 blockers, 1 warning fixed | 227 files, 6022 passed |
| T016 | Admin read functions for requests and releases | 1 round, 0 blockers, 3 suggestions fixed | 228 files, 6030 passed |
| T017 | Admin change functions: resend link, resend copy, record a written change | 1 round, 1 blocker and 1 warning fixed, concurrent release write deferred | 229 files, 6040 passed |
| T018 | The release-copy queue trigger in the jobs app | 1 round, 0 blockers, 3 suggestions fixed | 230 files, 6051 passed |
| T019 | Web routes for signing, admin resend, release change and the PDF download | 1 round, 1 blocker and 1 warning fixed | 231 files, 6074 passed |
| T020 | Booking form: rules, release choices, partner box and full-text dialog | 1 round, 0 blockers, 1 warning and 1 suggestion fixed | 232 files, 6087 passed |
| T021 | Booking form: child names, other adults, signature and consent | 1 round, 0 blockers, 1 suggestion fixed | 233 files, 6107 passed |
| T022 | The receipt shows the release, the copy and the other adults | 1 round, 0 blockers, 1 suggestion deferred | 234 files, 6110 passed |
| T023 | The signing page for other adults | 1 round, 0 blockers, 2 suggestions fixed | 235 files, 6126 passed |
| T024 | Admin list and request page for releases | 1 round, 0 findings, Link sent date deferred to T025 | 236 files, 6145 passed |
| T025 | Admin actions: resend link, resend copy, record a written change | 1 round, 0 blockers, 1 warning and 1 suggestion fixed | 237 files, 6169 passed |
| T026 | Infra: release-copy queues, web sender role and app settings | 1 round, 0 findings | 237 files, 6173 passed |
| T027 | Documentation: setup, runbook and manual checklist | 1 round, 0 blockers, 2 warnings and 1 suggestion fixed | 237 files, 6173 passed |
| T028 | Jobs entry import fix (partial; the server and core runtime follows in T029) | 1 round, 0 blockers, 2 warnings and 1 suggestion fixed | 237 files, 6175 passed |
| T029 | Decision 42: compile core and server to dist | 1 round, 0 blockers, 4 warnings fixed | 237 files, 6175 passed |
| T030 | Compile core and server to dist so the built jobs app loads | 1 round, 0 blockers, 2 suggestions fixed | 238 files, 6178 passed |

---

## Amendments

- **A1 (2026-12-11, T004):** the staged diff is 458 lines, over the 400-line guard. The user chose to waive the guard for T004 rather than split it. The plan's path `booking-request-build.ts` is corrected to `booking-request.ts` (where `buildRequestedBooking` lives) and `buildSignatureRequests` takes a fourth argument `now`. T004 also adds the error code `link_closed`.
- **A2 (2026-12-11, T006 onward):** T006 is 792 changed lines in 17 files, over the 400-line guard. The user chose to waive the guard for T006 and for every remaining task of F-15 rather than split them. Reviewers still check each diff in full.
- **A3 (2026-12-11, after T027):** the review of T027 found that the built jobs entry cannot load: `dist/index.js` imports `./release-copy` with no `.js` extension in a `"type": "module"` package, and `node` answers `ERR_MODULE_NOT_FOUND` (reproduced). Task T018 introduced it and Vitest does not see it. New task T028 [Jobs] added at the end of `plan.md`; Build goes back to in progress (27 of 28). Impact: T028 only.
- **A4 (2026-12-11, after T028):** T028 fixed the extensionless import, and the load then fails inside `packages/server/src`, because `@wcs/core` and `@wcs/server` export TypeScript source (`"exports": "./src/index.ts"`) with extensionless imports; the built jobs app, and so the Functions host, cannot start. The user chose to compile `core` and `server` to `dist`. New tasks at the end of `plan.md`: T029 [Docs] the decision in `architecture.md` (before code depends on it), T030 [Build] the compiled packages, the build order and a test that loads the built jobs entry. Build goes back to in progress (28 of 30). Impact: T029, T030, then Verify.

---

## Deferred Findings

- **T025 "Link sent <date>" is the request's `updatedAt` (accepted):** a resend stores the new token before it sends, so after a `send_failed` the date shows that attempt although no mail arrived. The admin sees `send_failed` at once and the old link is already dead, so the date misleads only until the next resend. A dedicated field would change the core schema and the signing write for no criterion; revisit if the studio reports confusion.

- **T023 minor points (not fixed):** `signing-form.tsx` casts `choice` and `partnerSharing` from our own 200 response without validating them. If `studioSettings()` fails, the closed page text reads "contact the studio at ." (empty address).

- **Process slip at T020 (2026-12-11):** the orchestrator's command chain tested `tail`'s exit code, so T020 was committed (406eb2a) although that task-check run printed FAIL (step test). Three reruns on the committed tree all passed (232 files, 6087 tests), so the failure looks transient, but its cause was not captured. Watch for a flaky web UI test. The chain now checks the script's own exit code.

_Review suggestions intentionally not applied, with the reason._

- `source/apps/web/components/book/use-send-request.ts:349` and `receipt.tsx`: the receipt reads the live form state, which stays editable while the send is in flight (only the button is disabled), so an edit during the send could show a release line that differs from what the server stored. The fix is a snapshot of the sent body in the F-14 hook, outside T022; take it in the Verify pass.

- T006 `source/packages/server/src/repositories/cosmos/documents.ts` (`markCopySent`): a read then an upsert, not an etag-conditional replace, so two concurrent marks could overwrite the first time; the mark only records a copy already sent, so a conditional write waits until the sender can run twice.
- T014 `source/packages/server/src/seed/seed.ts` (email templates): the seed only adds a template whose key has none, so a database seeded before F-15 keeps the old `booking-received` and `release-signing-request` texts (the old signing text greets `{clientName}`); the new `release-signed-notice` is added on rerun. Overwriting would erase edited texts (F-09 rule); the owner must re-save those two texts at Content → Emails or reset the emulator. Note it in the F-15 deployment steps at Verify; no Amendment, as nothing is deployed yet.
- T010 `source/packages/server/src/release/render-pdf.ts`: a name in a non-Latin script is drawn as "?" with a note on the copy (the stored record keeps the exact name); drawing it needs an embedded Unicode font (`@pdf-lib/fontkit` and a licensed font file), a decision for the user, not part of the plan.
- T017 `source/packages/server/src/release/admin-changes.ts` (`recordReleaseChange`): the release is read then replaced whole (`releases.put`), so a concurrent `markCopySent` or a second change could be overwritten; admin-only, one photographer, and a conditional release write needs a repository interface change outside T017 (same limit as the T006 note).

---

## Test Results

Verify run 2026-12-11 on `main`, clean tree, all 30 tasks committed. `source/scripts/task-check.sh`: PASS, tests: 238 files, 6178 passed (exit 0, no skipped or todo tests).

All 43 `[auto]` criteria have at least one passing test naming `F-15 AC-0xx`; no gaps. Test files per criterion (names of the files holding the `F-15 AC-0xx` tests, under `source/*/test/`):

| AC | Test files |
| -- | ---------- |
| 001 | release-section.test.tsx |
| 002 | release-texts.test.ts, booking-form-read.test.ts, release-section.test.tsx |
| 003, 005, 006 | session-request-release.test.ts, release-section.test.tsx |
| 004 | request-session-release.test.ts, release-texts.test.ts, release-section.test.tsx, booking-form-people.test.tsx |
| 007 | release-section.test.tsx |
| 008 | booking-form-people.test.tsx |
| 009, 010, 013 | session-request-release.test.ts, booking-form-people.test.tsx |
| 011 | release-build.test.ts, release-documents.test.ts, request-session-release.test.ts, repositories-release.test.ts |
| 012 | release-build.test.ts, session-request-release.test.ts, request-session-release.test.ts |
| 014 | release-build.test.ts, request-session-release.test.ts, release-texts.test.ts |
| 015, 016 | request-emails-release.test.ts (015 also seed-email-templates.test.ts) |
| 017 | request-emails-release.test.ts, seed-email-templates.test.ts, booking-receipt-release.test.tsx |
| 018 to 020 | signing.test.ts, release-signing-page.test.tsx (019, 020 also release-build.test.ts) |
| 021 | signing.test.ts, api-release.test.ts |
| 022 | signing.test.ts, release-admin-changes.test.ts, repositories-release.test.ts |
| 023 | signing.test.ts, seed-email-templates.test.ts |
| 024 | release-queue.test.ts, release-copy.test.ts, request-session-release.test.ts, built-entry.test.ts and others |
| 025 | release-copy.test.ts, agreement-store.test.ts, render-pdf.test.ts, deliver-copy.test.ts |
| 026, 027 | deliver-copy.test.ts, release-copy.test.ts |
| 028 | render-pdf.test.ts, release-copy.test.ts |
| 029, 030 | release-admin-read.test.ts, admin-bookings.test.tsx |
| 031 | release-documents.test.ts, release-admin-read.test.ts, admin-bookings.test.tsx |
| 032 | release-admin-read.test.ts, agreement-store.test.ts, api-release.test.ts |
| 033 | release-admin-read.test.ts, release-admin-changes.test.ts, api-release.test.ts, admin-booking-actions.test.tsx |
| 034 | admin-bookings.test.tsx |
| 035, 037 | release-documents.test.ts, release-admin-changes.test.ts, admin-booking-actions.test.tsx |
| 036 | release-documents.test.ts, api-release.test.ts |
| 038 | release-admin-changes.test.ts, api-release.test.ts |
| 039 | request-session-release.test.ts, booking-request-holiday.test.ts, repositories-release.test.ts |
| 040 | request-session-release.test.ts, booking-form-people.test.tsx |
| 041 | request-emails-release.test.ts, signing.test.ts, release-queue.test.ts, deliver-copy.test.ts, release-copy.test.ts |
| 042 | release-build.test.ts, session-request-release.test.ts, api-release.test.ts |
| 043 | release-signing-page.test.tsx (only one test file) |

Feature scope in `features.md` is covered (the scope table in `stories.md` maps every item to criteria).

Manual: AC-044, AC-045, AC-046 are `[device]`; `checklist.md` is confirmed and complete (results empty). Status: AWAITING CONFIRMATION; Verify stays Pending.

---

## Amendments

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```
