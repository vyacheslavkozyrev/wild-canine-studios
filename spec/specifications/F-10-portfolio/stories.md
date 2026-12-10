# User Stories — Portfolio (F-10)

Feature entry: `spec/documents/features.md` → F-10
Requirements owned by this feature: the F-10 scope items listed in **Requirement Coverage**; idea decisions 22 (one portfolio page with filters) and 35 (only the studio's real work).

Decisions from Specify (owner, 2026-12-07):

- **D1 — The server makes the web size and keeps nothing else.** The photographer uploads a photo of up to 15 MB (JPEG, PNG or WebP). The web app resizes it with `sharp` into a **web size** (long edge at most 2000 px, never enlarged, JPEG) and a **thumbnail** (long edge 600 px), removes the metadata (location and camera data) and turns it upright, stores only those two files, and discards the upload. No original is ever stored in the portfolio, so none can be served. A photo whose long edge is under 1000 px is refused as too small.
- **D2 — Images are served by the site, not by SAS links.** The `portfolio` container stays private. Pages show a photo through an image route of the site (not under a language prefix) that reads the file with the web app's identity and answers with long-lived cache headers; the address carries the photo's image version, so a new image is a new address. No storage address or SAS link appears in any page. Recorded in `architecture.md` as the next decision before code depends on it. Where Azure does not exist (tests and local runs) the same interface is backed by memory or by a git-ignored folder.
- **D3 — One list, one order.** Photos have one order, changed with "Move up" and "Move down" as in F-11 D6 (renumbered 1, 2, 3… and saved together). The public page, every filter and the home page's best photos all follow it.
- **D4 — A photo has one or more filters.** Dogs, Pets with People, Holiday, Gotcha Day; at least one is required. The public page's "All" shows every published photo.
  _Replaced by F-31: the fixed list of four is now an editable list in the database (`architecture.md` decision 36); the four are its launch data._
- **D5 — Description and caption.** The description (for screen readers, the image's `alt`) is required in English and Spanish. The caption (shown in the larger view) is optional in each language.
- **D6 — Unpublished first.** A new photo is saved unpublished; the photographer publishes it when it looks right. Only published photos reach the public page, the home page and the public API. Only a published photo can be a best photo on the home page, but the best-photo mark is kept when a photo is unpublished.
- **D7 — Delete is real, replace is not.** A photo can be deleted after a confirmation (its record and both image files); unpublish is the reversible way to hide one. A photo's image cannot be replaced: delete it and upload again.
- **D8 — The release choice is shown when known.** A photo may carry the id of the booking whose session it came from. The admin shows that session's release choice (private, pet only, portfolio only, full promotion) through a reader in `server`; F-10 ships a reader that finds no booking, F-14 and F-15 provide the real one, and F-17 adds "add to portfolio" from a session. A photo uploaded by hand shows "Uploaded directly". F-10 offers no way to pick a booking.
- **D9 — The launch photos move to the image store.** The six photos of the F-02 prototype leave `source/apps/web/public/portfolio/`; the seed script keeps them as seed assets, runs them through the same processing and stores them (only the missing ones, as every seed step), with captions and the Dogs filter, published and marked as best photos as today.

## Out of Scope

- Choosing a source booking or "add to portfolio" from a session, and enforcing a release before publishing (F-14 to F-17).
- Replacing a photo's image, cropping, rotating or editing in the admin (D7).
- Several photos in one upload, drag-and-drop ordering, bulk publish or delete.
- A Spanish admin interface (F-08 D3) and editing the page's headline text (F-07 content).
- Image search keywords, per-photo pages, sharing buttons, downloads of portfolio photos.
- Moving the gallery's originals and previews to Blob Storage (F-17); this feature adds only the `portfolio` container's use.
- Concurrency control between two open editors: the last save wins (one photographer).

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-10 AC-003`).

### US-001: The rules of a portfolio photo

**As a** developer
**I want** the photo document and the upload rules in `core`
**So that** the admin, the routes and the seed check the same rules

**Requirements:** F-10 description and caption in both languages, filters, publish, order, best photos; D1, D4, D5, D6

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: The portfolio photo document has the image version, web size and thumbnail dimensions, description (English, Spanish), caption (English, Spanish, each possibly empty), filters, order, published, best photo, an optional source booking id and `updatedAt`; the old `imagePath` field is gone. Table test of its schema: an empty description in either language, no filter, a filter that is not one of `dogs`, `pets-with-people`, `holiday`, `gotcha-day`, the same filter twice, a non-integer order and a missing flag are refused with the field's path and a code, never the value.
- [ ] AC-002 `[auto]`: `core` exports the upload rules: accepted types (`image/jpeg`, `image/png`, `image/webp`, judged from the file's content, not its name), at most 15 MB, long edge at least 1000 px. Table test: each limit exactly met passes and one unit beyond is refused with `unsupported_type`, `too_large` or `too_small`.
- [ ] AC-003 `[auto]`: `core` exports the order check for a portfolio (the new order must be exactly the stored ids) and the public selection: published photos in order, optionally of one filter, and the best photos (published and marked) in order. Table test with unpublished, unmarked and multi-filter photos.

---

### US-002: Making and storing the web size

**As a** developer
**I want** an uploaded photo turned into a web size and a thumbnail and stored behind one interface
**So that** no original is ever stored or served

**Requirements:** F-10 web-size images only; originals never served; D1, D2

#### Acceptance Criteria

- [ ] AC-004 `[auto]`: Processing a photo returns a web size (long edge at most 2000 px, never larger than the upload, JPEG), a thumbnail (long edge 600 px) and their pixel sizes. Fixtures: a 4000 × 3000 upload gives 2000 × 1500 and 600 × 450; a 1500 × 1000 upload stays 1500 × 1000 and the thumbnail is 600 × 400; a portrait photo with an EXIF orientation of "rotated" comes out upright.
- [ ] AC-005 `[auto]`: The processed files carry no EXIF, GPS or other metadata (a fixture with a GPS position gives files without it), and the upload's bytes are not kept anywhere: the image store holds exactly the two files per photo.
- [ ] AC-006 `[auto]`: A file that is not an image of an accepted type, an empty file, or a corrupt image is refused with `unsupported_type` (or `invalid_image`) and stores nothing. The error names a code only, never the file's name or content.
- [ ] AC-007 `[auto]`: The image store interface (save, read and delete the two files of a photo) has an in-memory implementation for tests, a folder implementation for local runs (git-ignored) and an Azure Blob Storage implementation of the `portfolio` container with the web app's identity; the factory picks one from the environment as the repository factory does. The same contract tests run against the memory and folder implementations; reading a missing file answers `not_found`, never an error that names a path.

---

### US-003: The public image route

**As a** visitor
**I want** photos to load fast
**So that** the portfolio feels light on my phone

**Requirements:** F-10 web-size images only; originals never served; D2

#### Acceptance Criteria

- [ ] AC-008 `[auto]`: The image route answers a published photo's web size and thumbnail with `Content-Type: image/jpeg`, `Cache-Control: public, max-age=31536000, immutable` and the address's image version; an unknown id, an unknown size or a version that is not the photo's current one answers 404; an unpublished photo answers 404 too. No other size exists: a request for `original` answers 404.
- [ ] AC-009 `[auto]`: When the store can't be read the route answers 503 without caching headers and logs an error code only; no response or log line contains a storage address, a SAS token or a file name from the upload.

---

### US-004: The public portfolio page

**As a** visitor
**I want** to browse the studio's photos and narrow them by kind
**So that** I can see the sessions I care about

**Requirements:** F-10 one portfolio page with the filters; web-size images only; idea decisions 22, 35; D3, D4, D6

#### Acceptance Criteria

- [ ] AC-010 `[auto]`: `/portfolio` and `/es/portfolio` replace the "Coming soon" stub: a heading, a row of filter links (All, Dogs, Pets with People, Holiday, Gotcha Day, in the page's language, from the message files), and a grid of the published photos in order, each a thumbnail with its description in the page's language as `alt`, its width and height set so the page does not jump while loading, and `loading="lazy"` for all but the first row. The page is rendered on the server and works without script (a photo is a link to its web size).
- [ ] AC-011 `[auto]`: `?filter=dogs` (and `pets-with-people`, `holiday`, `gotcha-day`) shows only the published photos with that filter, in order; the chosen link is marked `aria-current="page"`; a missing or unknown `filter` shows All. A photo with two filters shows under both. The filter links are real links (`href="?filter=…"`) so a filtered view can be shared; the chosen filter is the same in Spanish.
- [ ] AC-012 `[auto]`: When no published photo matches the filter the page shows "No photos here yet." (translated) with a link to All, and when there are no published photos at all, "Photos are coming soon." and the booking button of the frame; never an empty grid.
- [ ] AC-013 `[auto]`: When the photos can't be read (`unavailable`) and the page isn't cached, it answers the site's error page in the request's language with status 500, as F-07 AC-020; no text of the failure is shown. All texts come from `en.json` and `es.json`, which keep the same keys.
- [ ] AC-014 `[auto]`: The page's metadata (title, description) is per language as the other pages; the page loads no image larger than the web size and its markup contains no storage address.

---

### US-005: The larger view

**As a** visitor
**I want** to open a photo larger
**So that** I can look at the details

**Requirements:** F-10 a larger view

#### Acceptance Criteria

- [ ] AC-015 `[auto]`: Activating a photo (click, Enter, Space) opens a dialog (`role="dialog"`, `aria-modal`, labelled by its caption or description) with the web-size image, the caption when there is one, "Close", "Previous" and "Next" buttons (44 × 44 px touch targets), and a position ("3 of 12"). Focus moves into the dialog and returns to the photo that opened it on close; Tab stays inside while it is open.
- [ ] AC-016 `[auto]`: Escape and the Close button close the dialog; the left and right arrow keys and the Previous and Next buttons move through the photos of the current filter (the first has no Previous, the last no Next); the page behind does not scroll while it is open. The photo shown is the one the visitor chose, not the first.
- [ ] AC-017 `[device]`: On a phone (below 1024 px) and a desktop browser, in English and Spanish: the larger view fits the screen in portrait and landscape without cropping, Previous and Next work by touch and keyboard, and a screen reader announces the dialog, the description and the caption.

---

### US-006: Seeing and ordering the photos in the admin

**As a** photographer
**I want to** see all my portfolio photos and set the order
**So that** I know what is online and show my best work first

**Requirements:** F-10 order, publish and unpublish, best photos, the release choice of a session; D3, D6, D8

#### Acceptance Criteria

- [ ] AC-018 `[auto]`: `/admin/portfolio` replaces the F-08 "not available yet" page and lists every photo, published or not, in order: its thumbnail (with its English description as `alt`), the English caption or description, its filters, "Published" or "Not published", "Best photo" when marked, and its source ("Uploaded directly", or "From a session — release: Full promotion" when a source booking is set and the reader knows it, "From a session — release not found" when it doesn't). Each row links to `/admin/portfolio/<id>`; "Add a photo" opens `/admin/portfolio/new`. All labels come from `admin.en.json`.
- [ ] AC-019 `[auto]`: Each row has "Move up" and "Move down" buttons with names that include the photo's description ("Move photo A husky… up"); the first row has no "Move up" and the last no "Move down". Pressing one swaps the photo with its neighbour, saves the new order through the admin route, shows "Order saved. The site shows the change now.", keeps focus on the moved row's button, and while saving every Move button is inactive (`aria-disabled="true"`). A failed save puts the list back and shows "Couldn't save the order. Please try again."; the order function refuses a list that is not exactly the stored ids (`invalid_order`) and stores nothing.
- [ ] AC-020 `[auto]`: With no photos the list shows "No photos yet." and "Add a photo". When the photos can't be read the page shows "Couldn't load the photos. Please try again." and no photo data. `/admin/portfolio/<id>` with an unknown id answers 404.

---

### US-007: Adding a photo

**As a** photographer
**I want to** upload a photo with its texts and filters
**So that** it can go on the site

**Requirements:** F-10 uploading portfolio images, a description of each image, a caption in both languages, the filters; D1, D4, D5, D6

#### Acceptance Criteria

- [ ] AC-021 `[auto]`: `/admin/portfolio/new` shows a form: a file field ("Photo", with the note "JPEG, PNG or WebP, up to 15 MB, at least 1000 px on the long side. The site keeps a web-size copy only; your original is not stored."), description (English, Spanish) with the hint "Describe the photo for someone who can't see it.", caption (English, Spanish, optional), the four filters as checkboxes, and "Published" and "Best photo (home page)" checkboxes, both unticked; each field has a visible label and the English and Spanish fields are labelled with their language.
- [ ] AC-022 `[auto]`: Saving sends the form (multipart) to the admin route, which processes the file, stores the two images, then saves the record last in the order with a new id and the image version, and opens `/admin/portfolio/<id>` with "Photo added. The site shows the change now." only when it is published; an unpublished photo says "Photo added. It is not published yet." While the upload runs the save button is disabled and says "Uploading…".
- [ ] AC-023 `[auto]`: A refused value is shown next to its field as in F-11 AC-009 (`aria-invalid`, `aria-describedby`, focus on the first wrong field, typed texts and ticked filters kept; a file can't be kept, so it is asked for again): no file ("Choose a photo."), a type, size or dimension refused by AC-002 (one message each), an empty description, no filter ("Choose at least one filter."). Nothing is stored when anything is refused.
- [ ] AC-024 `[auto]`: When the images are stored but the record can't be saved, the stored images are removed and the form shows "Couldn't save. Please try again." with the typed texts kept; when the image store can't be written, the same message and no record. A failed attempt leaves no image behind and no record.

---

### US-008: Editing a photo

**As a** photographer
**I want to** change a photo's texts and filters, publish or hide it and mark my best ones
**So that** the portfolio and the home page show what I want

**Requirements:** F-10 description and caption, filters, publish and unpublish, best photos for the home page, the release choice of a session; D4, D5, D6, D8

#### Acceptance Criteria

- [ ] AC-025 `[auto]`: `/admin/portfolio/<id>` shows the photo's web size, the form of AC-021 without the file field (filled with the stored values), the source line of AC-018 ("Source: Uploaded directly" or the session's release choice), and "← Portfolio".
- [ ] AC-026 `[auto]`: Saving calls `savePortfolioPhoto` with the current time and keeps the photo's id, image version, size, order and source unchanged; on success the form shows "Saved. The site shows the change now." and holds the saved values. The portfolio page shows the new description, filters and caption on its next request; an unpublished photo is gone from the portfolio page, the home page and the public API, and a best photo is on the home page in its order position.
- [ ] AC-027 `[auto]`: The checks of AC-023 apply (empty description, no filter), and a failure to save shows "Couldn't save. Please try again." above the save button with the typed values kept. While saving the button is disabled and says "Saving…".
- [ ] AC-028 `[auto]`: Marking a photo as a best photo when it isn't published is allowed and shows the note "Shown on the home page once it is published."; unpublishing a best photo keeps the mark.

---

### US-009: Deleting a photo

**As a** photographer
**I want to** delete a photo I no longer want
**So that** it is gone from the site and from storage

**Requirements:** F-10 uploading portfolio images (management); D7

#### Acceptance Criteria

- [ ] AC-029 `[auto]`: The edit page has "Delete photo", which asks "Delete this photo? It is removed from the site and can't be brought back. To hide it for now, unpublish it instead." with "Delete" and "Keep"; "Keep" changes nothing. "Delete" calls the admin route, which removes the record first and then the two stored images, closes up the order (1, 2, 3…), and opens `/admin/portfolio` with "Photo deleted. The site shows the change now."
- [ ] AC-030 `[auto]`: When the record can't be removed nothing changes and the page shows "Couldn't delete. Please try again."; when the record is removed but an image can't be, the photo is still reported deleted, the failure is logged as an error code and the photo id only, and the public image route answers 404 for it.

---

### US-010: Change functions and admin routes

**As a** developer
**I want** every portfolio change to go through `server`'s change functions and thin admin routes
**So that** the rules sit in `core` and only the admin can change the portfolio

**Requirements:** F-10 admin management (architecture decision 30); D1, D3, D6, D7

#### Acceptance Criteria

- [ ] AC-031 `[auto]`: `server` has change functions to add a photo (process, store, save), save a photo, save the order and delete a photo, each validating through `core`, writing through the repository and the image store, and revalidating the portfolio tag and the pages that show photos (F-07 AC-013); a refused change writes nothing and calls no revalidation. `savePortfolioPhoto` refuses a change to a stored photo's image, size, source or order (`field_fixed`).
- [ ] AC-032 `[auto]`: The admin routes — add (multipart), save, save the order and delete — each only wraps its change function: without an admin session they answer 401 and change nothing, as the F-08 routes; a refused value answers 400 with each error's field path and code; a body above 15 MB answers 413 before it is read into memory; `unavailable` answers 503; success answers 200 with the saved data. No route logs a request body or a file name.
- [ ] AC-033 `[auto]`: The public API `GET /api/portfolio/featured` keeps answering the published best photos in order, each with its description, caption, filters, the web-size and thumbnail addresses of the image route and their sizes, and no source booking, release choice, storage address or personal data.

---

### US-011: The launch photos and the home page

**As a** photographer
**I want** the six photos already on the site to become ordinary portfolio photos
**So that** I manage them the same way and nothing on the home page changes

**Requirements:** F-10 best photos for the home page; D9

#### Acceptance Criteria

- [ ] AC-034 `[auto]`: The seed script processes the six prototype photos (kept as seed assets under `source/packages/server/seed/`, removed from `source/apps/web/public/portfolio/`) into the image store and creates their records — Dogs filter, captions in both languages, published, best photos, in the launch order — only when the record is missing, and never overwrites a photo or a file already there, so running it again changes nothing.
- [ ] AC-035 `[auto]`: The home page's "best photos" section shows the published best photos from the new image route (thumbnail or web size by layout) with their descriptions as `alt`, in order; when none is published the section is not shown, as F-06 does today. No page or test refers to `/portfolio/<file>.jpg` paths any more.
- [ ] AC-036 `[device]`: With the emulator seeded and the web app running (`CLAUDE.md` Setup), signed in as the admin: add a real photo, publish it, mark it a best photo, move it first and filter it as Holiday; open `/portfolio?filter=holiday` and the home page in English and Spanish without restarting: the photo is there with its description and caption in the larger view. Unpublish it and reload: it is gone. Delete it and open its image address: 404.

---

### US-012: Storage in Azure, and not losing typed changes

**As a** photographer
**I want** the portfolio to work on the live site and warn me before I lose typed text
**So that** I can trust it

**Requirements:** F-10 originals never served; D2; as F-08 AC-050

#### Acceptance Criteria

- [ ] AC-037 `[device]`: On the deployed develop site (after the first Azure deployment): upload a photo; it appears in the `portfolio` container as two files only (web size and thumbnail, no original), the public page shows it, `curl` of the image address answers 200 with the immutable cache header, and no page, response or log contains a storage address or SAS token. Blocked until the first deployment (see `azure-deployment-pending` in the project memory).
- [ ] AC-038 `[auto]`: In the add form and the edit form, leaving with unsaved edits — through "← Portfolio", a navigation entry, "View site", "Sign out" or a photo's link in the list — first asks "Leave without saving? Your changes will be lost." with "Leave" and "Stay"; "Stay" keeps the page and the typed values, "Leave" goes on; with no unsaved edits nothing is asked; closing or reloading the tab with unsaved edits triggers the browser's own leave prompt (`beforeunload`).

---

## Requirement Coverage

| Requirement | Covered by |
|---|---|
| F-10 admin: uploading portfolio images | AC-004, AC-005, AC-006, AC-007, AC-021, AC-022, AC-023, AC-024, AC-031, AC-032 |
| F-10 admin: a description of each image (for screen readers) | AC-001, AC-010, AC-021, AC-023, AC-026 |
| F-10 admin: a caption in both languages | AC-001, AC-015, AC-021, AC-026 |
| F-10 admin: the filters each image belongs to (one or more) | AC-001, AC-003, AC-011, AC-021, AC-023, AC-026 |
| F-10 admin: publish and unpublish | AC-003, AC-018, AC-022, AC-026, AC-028 |
| F-10 admin: order | AC-003, AC-019, AC-031 |
| F-10 admin: best photos for the home page | AC-003, AC-026, AC-028, AC-033, AC-034, AC-035, AC-036 |
| F-10 admin: delete a photo (D7) | AC-029, AC-030, AC-031, AC-032 |
| F-10 public: one portfolio page with the filters | AC-010, AC-011, AC-012, AC-013, AC-014 |
| F-10 public: web-size images only | AC-004, AC-008, AC-014, AC-033 |
| F-10 public: a larger view | AC-015, AC-016, AC-017 |
| F-10 originals are never served | AC-004, AC-005, AC-008, AC-009, AC-037 |
| F-10 the admin shows the release choice of a session when an image comes from one | AC-018, AC-025 |
| F-10 changes live without a deploy | AC-026, AC-031, AC-036 |
| F-10 only the admin changes the portfolio | AC-032 |
| F-10 the launch photos become ordinary photos (D9) | AC-034, AC-035 |
| F-10 forms keep typed changes (as F-08 AC-050) | AC-038 |
