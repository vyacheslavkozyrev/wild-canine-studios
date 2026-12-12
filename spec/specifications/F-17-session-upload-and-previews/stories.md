# User Stories — Session upload and watermarked previews (F-17)

Feature entry: `spec/documents/features.md` → F-17
Requirements owned by this feature: the F-17 scope items (see Requirement Coverage); idea decisions 6 (watermark), 7 (no limit on photos), 28 (delivery due date)

## Decisions (Specify, 2026-12-12)

- **D1 Session state:** the booking moves from `confirmed` to `in_editing` when the first original of the session is stored (its upload finished and confirmed). Uploads are accepted only for a booking in `confirmed` or `in_editing`, and only while no gallery is published for it (publishing is F-18).
- **D2 Direct upload:** the admin page asks `web` for a short-lived upload SAS for one blob in the `originals` container (blob name derived from the booking and photo ids, never from the file name); the browser sends the file straight to Blob Storage in blocks, with no limit on size or count. When the upload finishes the browser tells `web`, which checks that the blob exists and queues the preview job (the same queue pattern as F-15, so it also runs locally on Azurite; this replaces the "Blob-created event" of architecture §2 and is recorded in `architecture.md` in the plan).
- **D3 File types:** JPEG, PNG and WebP are accepted (checked by extension and type in the browser, and by content in the job); HEIC is not, because the `sharp` build of the project has no HEVC decoder (decided 2026-12-12: the photographer exports to JPEG; HEIC may come later as its own feature); anything else is rejected before upload. The preview is always a JPEG. RAW formats are out of scope.
- **D4 Failures:** an upload retries itself up to 3 times with a pause, then shows **Retry**. A preview that fails is retried by the job (queue redelivery, at most 3 tries) and then the photo is `failed`; the admin can press **Retry** (queue it again) or **Remove**.
- **D5 Removal:** removing a photo deletes its original, its preview and its record at once, after a confirmation, and only while the gallery is not published. After publishing the action is gone (later changes belong to F-18).
- **D6 Preview:** web size (long edge at most 2000 px, never enlarged), turned upright from the metadata, all metadata removed, the F-02 watermark burned in (mark and name, white, centred, 62% of the width at 62% opacity, plus the diagonal repeat at 32%), JPEG, written to the `previews` container. The original is never altered.
- **D7 Photo state:** `uploading`, `processing`, `ready` or `failed`, stored on the `Photo` record, which the admin page reads. The records are documents of the `bookings` container (type `photo`, partition `/type`, booking id), written through `server` repositories.

## Out of Scope

- Publishing the gallery, the link and the password, the client gallery, the email to the client (F-18).
- Full-size downloads, zips, and anything the client sees (F-19, F-20).
- Deleting photos by retention, the close and deletion dates (F-21); removing a photo after the gallery is published.
- HEIC and RAW formats, editing or reordering photos, a cover photo, renaming files.
- Uploading to a booking that is not `confirmed` or `in_editing`; uploading from a phone camera roll as a special flow.
- The dashboard of due dates across all sessions (F-23).

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-17 AC-003`).

### US-001: Open a session's photo page

**As the** photographer
**I want to** open the photos of a confirmed session in the admin area and see when they are due
**So that** I know which session I am uploading to and how much time I have

**Requirements:** F-17 session shows its delivery due date

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: A booking in `confirmed` or `in_editing` has a **Photos** page in the admin area, linked from its booking page; the page shows the client, the service and its photo count, and the agreed time.
- [ ] AC-002 `[auto]`: The page shows the delivery due date computed by `core` from the agreed time and the booking's terms (`deliveryDays`; a holiday mini uses its announced delivery date), as a date in America/Chicago; after a reschedule it shows the recomputed date.
- [ ] AC-003 `[auto]`: When the due date is today or past and the gallery is not published, the page marks it as due or overdue in words, not by colour alone.
- [ ] AC-004 `[auto]`: A booking in any other state (`requested`, `awaiting_deposit`, declined, cancelled, closed, expired) has no upload: the page says why and offers no upload control; a direct request for an upload SAS is refused.
- [ ] AC-005 `[auto]`: The page needs the admin sign-in (F-08); a visitor without it is turned away like the other admin pages, and so is any request for an upload SAS.
- [ ] AC-006 `[auto]`: The admin texts of the page come from `admin.en.json`; none is written in a component.

---

### US-002: Upload originals straight to storage

**As the** photographer
**I want to** drop any number of originals of any size on the page and see each one's progress
**So that** I can deliver the whole session without worrying about limits

**Requirements:** F-17 any number of originals of any size, straight to Blob Storage, with progress and retry

#### Acceptance Criteria

- [ ] AC-007 `[auto]`: `web` issues a write-only SAS for one blob of the `originals` container, valid for a short time (at most 1 hour), with a blob name built from the booking id and a new photo id; the file name never forms the blob name; the SAS gives no read, list or delete right and no access to another blob.
- [ ] AC-008 `[auto]`: Requesting the SAS creates the photo record (file name, size, content type, state `uploading`); a file name is stored as text only and shown escaped.
- [ ] AC-009 `[auto]`: Files whose type is not JPEG, PNG or WebP (HEIC included) are rejected before any SAS is issued, and the page says which files were skipped and why; the others in the same drop still upload.
- [ ] AC-010 `[auto]`: There is no limit on the number or size of files in `web` or in the request validation; a file is sent in blocks so that a large one does not need to fit in memory.
- [ ] AC-011 `[auto]`: Each file shows its own progress (percent and bytes), and a summary line shows how many are done, uploading and failed; the page uploads a few files at a time and queues the rest.
- [ ] AC-012 `[auto]`: A failed upload retries itself up to 3 times with a pause, then shows the file as failed with **Retry**; **Retry** continues with a new SAS for the same photo record while the page still holds the file.
- [ ] AC-013 `[auto]`: When the browser reports an upload finished, `web` checks that the blob exists and has the size sent; only then does it set the state `processing` and queue the preview job; a report for a missing or smaller blob is refused and the photo stays `uploading`.
- [ ] AC-014 `[auto]`: The first confirmed original moves a `confirmed` booking to `in_editing` through the state machine in `core`; later ones leave it as it is; it happens once even when two uploads finish together.
- [ ] AC-015 `[auto]`: Reporting a finished upload twice queues the preview job once.
- [ ] AC-016 `[auto]`: A photo left in `uploading` with no progress for 24 hours is shown as failed with only **Remove** (the browser no longer holds the file, so the photographer drops it again); it never blocks the session.
- [ ] AC-017 `[device]`: Dropping about 50 real originals (a mix of sizes, including one over 100 MB) on the admin page in a browser uploads all of them directly to Blob Storage in Azure with progress; the page stays responsive; switching the network off for a moment and on again lets the failed files be retried.

---

### US-003: Watermarked web-size previews

**As the** photographer
**I want to** have each original turned into a watermarked web-size preview automatically
**So that** the client can later choose photos without any original being exposed

**Requirements:** F-17 each original gets a web-size preview with the watermark of F-02

#### Acceptance Criteria

- [ ] AC-018 `[auto]`: The preview job reads the original from `originals` and writes a JPEG preview to the `previews` container at the blob name derived from the photo id; the long edge is at most 2000 px, a smaller image is not enlarged, and the proportions are kept.
- [ ] AC-019 `[auto]`: The preview is turned upright from the original's orientation, and all metadata (EXIF, GPS, camera and owner data) is removed from it.
- [ ] AC-020 `[auto]`: The watermark of F-02 (mark and name, white, centred, 62% of the preview width at 62% opacity, plus the diagonal repeat at 32% opacity) is burned into the pixels of the preview; the preview file alone, without any overlay, shows it; the same size and opacity apply to a portrait and a landscape photo.
- [ ] AC-021 `[auto]`: The watermark artwork is read from a file of the repository (the F-02 files) and is the same for every photo; a missing artwork file fails the job with a clear error and no preview is written.
- [ ] AC-022 `[auto]`: A PNG or WebP original gives the same kind of preview as a JPEG; a file whose content is not an image (for example a renamed text file) ends in `failed` with a reason code, not a crash of the job.
- [ ] AC-023 `[auto]`: The original is never changed or moved by the job, and the preview is never written over an existing preview of another photo.
- [ ] AC-024 `[auto]`: When the preview is written, the photo record becomes `ready` with the preview's size in pixels and bytes; processing the same message twice gives one preview and one `ready` record.
- [ ] AC-025 `[auto]`: A failed preview is retried by the queue up to 3 times; after the last try the photo becomes `failed` with a short reason code, and the message goes to the poison queue as in F-15.
- [ ] AC-026 `[auto]`: The job logs the booking id, photo id, state and error code only; never a file name, a client name, an email, a token or a signed URL.
- [ ] AC-027 `[auto]`: The `originals` and `previews` containers stay private; the upload SAS is the only access `web` gives to `originals`, and no URL to a preview or an original is issued for any public or client page in this feature.
- [ ] AC-028 `[auto]`: The infra template declares the queue for the preview job and its poison queue, and the browser-upload rule (CORS) of the storage account for the web site's origin only, with the methods and headers a block upload needs; the Bicep tests cover both.
- [ ] AC-029 `[device]`: On the real previews of three photos (a light one, a dark one and a portrait one), the watermark is visible and readable but the photo stays easy to judge; it cannot be cropped away without losing a large part of the photo; the photographer accepts it.

---

### US-004: See each photo's state

**As the** photographer
**I want to** see a list of the session's photos with their states
**So that** I know what is ready, what is still working and what needs me

**Requirements:** F-17 the session shows each photo's state (uploading, processing, ready, failed)

#### Acceptance Criteria

- [ ] AC-030 `[auto]`: The page lists every photo of the booking with its file name, size and state (`uploading`, `processing`, `ready`, `failed`), the state written in words and not by colour alone, and the counts per state above the list.
- [ ] AC-031 `[auto]`: A `ready` photo shows its preview as a thumbnail through a short-lived read SAS or an admin-only route that serves the preview; it never shows the original; the link works only for a signed-in admin.
- [ ] AC-032 `[auto]`: While any photo is `uploading` or `processing`, the page refreshes the states on its own every few seconds, and stops when none is; the refresh does not reset the scroll position or the state of a pending removal confirmation.
- [ ] AC-033 `[auto]`: A `failed` photo shows its reason in plain words (for example "the file is not an image") and has **Remove**, and **Retry** (the preview again) only when a retry can work: a preview that failed after its tries has it; a file that is not an image has only **Remove**.
- [ ] AC-034 `[auto]`: With no photos the page shows an empty state that explains how many photos the service includes and invites the photographer to upload; with more photos than the service includes it states the count without blocking (the client chooses, and extras are F-19).
- [ ] AC-035 `[auto]`: The list is ordered by upload time with the file name as a tie break, and with a very long list (1000 photos) the page still renders the rows without blocking the browser (the rows are paged or windowed).
- [ ] AC-036 `[auto]`: The page works at a phone width: no horizontal scroll at 360 px, the controls are at least 44 × 44 px, and every control has an accessible name from `admin.en.json`.

---

### US-005: Remove a photo before publishing

**As the** photographer
**I want to** remove a wrong or failed photo while the gallery is not yet published
**So that** the client never sees it and storage holds only what is needed

**Requirements:** F-17 allows removing a photo before the gallery is published

#### Acceptance Criteria

- [ ] AC-037 `[auto]`: Each photo has **Remove**; it asks for confirmation naming the photo, and removing does nothing until it is confirmed; the confirmation can be cancelled with the keyboard and returns the focus to the photo.
- [ ] AC-038 `[auto]`: On confirmation `server` deletes the original, the preview and the photo record; a blob that does not exist (a failed photo that never finished uploading) is not an error; the page shows the photo gone and the counts updated.
- [ ] AC-039 `[auto]`: When the deletion of a blob fails, the record is kept, the photo is shown with the error, and **Remove** can be tried again; a record is never deleted while its blobs remain.
- [ ] AC-040 `[auto]`: A photo that is `processing` can be removed; the preview job, finding no record or no original, ends without writing a preview and without an error state.
- [ ] AC-041 `[auto]`: Removing is refused by `server` once the gallery of the booking is published (the rule is in `core`: unpublished only) and the page shows no **Remove** then; a direct call is answered with a clear error and changes nothing.
- [ ] AC-042 `[auto]`: Removing the last photo of an `in_editing` booking leaves it `in_editing` (no step back in the state machine).
- [ ] AC-043 `[auto]`: Removal is for one photo at a time; there is no bulk remove in this feature.

---

### US-006: Rules, privacy and documents

**As the** owner
**I want to** keep the originals private and the documents up to date
**So that** the rules of the project hold

**Requirements:** architecture decision 3; CLAUDE.md working rules

#### Acceptance Criteria

- [ ] AC-044 `[auto]`: No log line, error message or email written by this feature holds a file name, a client name, an email address, a password, a token or a SAS URL (a test with fakes scans the captured logs).
- [ ] AC-045 `[auto]`: `core` holds the photo state names, the upload rules (booking states, gallery not published, accepted types) and the delivery due date use, as pure functions; `server` holds the repository and the Blob Storage code; `web` only wraps them; the dependency-direction lint passes.
- [ ] AC-046 `[auto]`: `architecture.md` (§2 Photos, §3 Photo, decision list) and `CLAUDE.md` setup name the queue-started preview job, the photo document, the state names, and the new local settings (the preview queue connection and the local originals and previews folder or Azurite blob connection).
- [ ] AC-047 `[auto]`: The feature works locally without Azure: with Azurite for blobs and queues, the upload, the preview job and the page work end to end; without the queue setting the page says that previews are not set up, and the photo stays `processing`.

---

## Requirement Coverage

| Requirement | Covered by |
|---|---|
| Upload any number of originals of any size to a confirmed session | AC-004, AC-009, AC-010, AC-011, AC-017 |
| Straight to Blob Storage | AC-007, AC-010, AC-013, AC-027, AC-028 |
| Progress and retry | AC-011, AC-012, AC-016, AC-017, AC-033 |
| The session shows its delivery due date | AC-001, AC-002, AC-003 |
| Each original gets a web-size preview with the watermark of F-02 | AC-018, AC-019, AC-020, AC-021, AC-022, AC-023, AC-024, AC-025, AC-029 |
| Each photo's state (uploading, processing, ready, failed) | AC-008, AC-013, AC-024, AC-025, AC-030, AC-031, AC-032, AC-033, AC-034, AC-035 |
| Remove a photo before the gallery is published | AC-037, AC-038, AC-039, AC-040, AC-041, AC-042, AC-043 |
| Booking moves to `in_editing` (state machine) | AC-014, AC-042 |
| Admin-only access and texts | AC-005, AC-006, AC-036 |
| Privacy, layering, documents, local run | AC-026, AC-027, AC-044, AC-045, AC-046, AC-047 |
