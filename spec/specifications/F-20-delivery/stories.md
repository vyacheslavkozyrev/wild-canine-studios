# User Stories — Delivery (F-20)

Feature entry: `spec/documents/features.md` → F-20
Requirements owned by this feature: the F-20 scope items (see Requirement Coverage); idea decisions 4 and 6 (originals never public), 9 (download), 14 (60-day window, back-up advice), 30 (gallery rules); architecture decisions 3 (originals never public), 46 D7 (this feature starts where F-19 stops)

## Decisions (Specify, 2026-12-15)

- **D1 What is delivered:** the photos the client chose and paid for (the order's selected photos, marked delivered by F-19). A photo that was not chosen is never reachable at full size, in a download link, in the zip or by guessing an id.
- **D2 Who and when:** a download needs the F-18 unlocked-gallery cookie, a paid order (`paid`, booking `delivered`) and an open gallery (`gallery_open` window: before `reopenedUntil`, or else `closesAt`). After the gallery closes, nothing is downloadable (F-21 explains restoring).
- **D3 Single photo:** one short-lived read SAS to the original (at most 15 minutes), issued by `server` on each click, with `Content-Disposition: attachment` and the original file name. The gallery page never contains an original's URL in its markup; the link is created when the client presses Download.
- **D4 Zip:** one zip of all delivered photos, built **once** by a queue-started job in `jobs` (queue message with the booking id only) into the `deliveries` container, stored without recompression, streamed (no whole zip in memory). It is served by a short-lived read SAS like a single photo. The streaming zip library is chosen in Plan (architecture §4, "Zip").
- **D5 Zip states:** `none` (not paid), `preparing` (queued or running), `ready`, `failed` (a reason code). A failed message is tried 3 times, then goes to the poison queue (same pattern as F-17). While `preparing` the page says so and refreshes by itself; single downloads work at once. `failed` tells the client to download photos one by one or contact the studio. The admin booking page shows the zip state, and a **Build the zip** button (only when `none` or `failed`).
- **D6 Delivery email:** sent right after payment (owner, 2026-12-15), from the same paid path as the webhook and the zero-balance confirm, in the booking's language: the gallery link (not the password), the close date, the advice to back up, the gallery rules link, and what the client can download. It does not wait for the zip. Sent once per order (idempotent; a webhook retry or a repeat of the zero-balance confirm never sends a second one); a send failure does not undo payment, is recorded on the order, and the admin can **Resend the delivery email**.
- **D7 Grid:** the grid keeps the watermarked previews (owner, 2026-12-15); a delivered photo shows a **Download** button, and the page says the downloaded file has no watermark. No clean web-size copy is made.
- **D8 Deleting and the zip:** the zip is derived data. F-21 deletes it with the originals; this feature only creates it.
- **D9 Language:** the gallery page and the email use the booking's language; the site's language switch changes the page only.
- **D10 Privacy:** no log line, message or error holds a file name, a SAS URL, a token, an email address or a name; a queue message holds only ids.

## Out of Scope

- Closing galleries, restoring them and deleting originals, previews and zips (F-21).
- The review invitation after delivery (F-22).
- A clean (unwatermarked) web-size copy for the grid, a lightbox, or in-browser viewing of originals.
- Zip of a part of the photos, zips split by size, or a download counter shown to the client.
- Delivering more photos after payment, or moving to a bigger service (idea decision 2).
- Prints and products (F-26); client accounts (F-29).
- Admin download of a client's photos (the admin already has the originals from F-17).
- New rate limits beyond F-18's.

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-20 AC-003`).

### US-001: Download a single photo

**As a** client who has paid
**I want to** download each of my photos at full size, without the watermark
**So that** I can keep and use them

**Requirements:** F-20 scope (each paid photo at full size, each download a short-lived link, unpaid photos never reachable)

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: A paid order's gallery page shows a Download button on each delivered photo and no Download button on a photo that was not chosen.
- [ ] AC-002 `[auto]`: Pressing Download makes `server` return a read SAS to that photo's original, valid for at most 15 minutes, read-only, for that one blob, with a download file name and the attachment disposition.
- [ ] AC-003 `[auto]`: The SAS is created when Download is pressed; the page's HTML and data hold no original blob URL and no SAS.
- [ ] AC-004 `[auto]`: A photo id that is not in the order's delivered photos (a photo of the gallery that was not chosen, a photo of another booking, an unknown id) returns not found and issues no SAS.
- [ ] AC-005 `[auto]`: A request without the unlocked-gallery cookie, with an expired or tampered cookie, or after the password changed, is refused and issues no SAS.
- [ ] AC-006 `[auto]`: When the order is not `paid` (selecting or awaiting payment), the download request is refused and issues no SAS, even for a chosen photo.
- [ ] AC-007 `[auto]`: When the gallery is closed (past `closesAt`, or past `reopenedUntil` after a restore) or not open, the download request is refused and issues no SAS.
- [ ] AC-008 `[auto]`: The download is allowed up to the last moment the gallery is open and refused from the instant it closes (table-driven on the window edge, with the time passed in).
- [ ] AC-009 `[auto]`: A photo whose original blob is missing returns an error the page shows as "this photo is not available, contact the studio"; no SAS is issued for a missing blob and the other photos are unaffected.
- [ ] AC-010 `[auto]`: Pressing Download twice issues two independent links; an expired link is not reused (a new press makes a new one).
- [ ] AC-011 `[auto]`: Previews of delivered photos are still served with the preview SAS; no preview URL ever points at an original.

---

### US-002: Download all photos as one zip

**As a** client who has paid
**I want to** download all my photos in one file
**So that** I do not have to save them one by one

**Requirements:** F-20 scope (a zip of all of them; each download a short-lived link)

#### Acceptance Criteria

- [ ] AC-012 `[auto]`: When the order becomes paid, one message with the booking id only is sent to the zip queue, from the shared paid path (webhook and zero-balance confirm alike); the zip state becomes `preparing`.
- [ ] AC-013 `[auto]`: A repeated webhook, a repeated zero-balance confirm or a retry after a half-done paid path queues the zip at most once per order (idempotent) and never restarts a zip that is `ready`.
- [ ] AC-014 `[auto]`: The zip job reads the order's delivered photos only, adds each original under its file name (a repeated name gets a numeric suffix, a name with a path or unsafe characters is cleaned), writes the zip into `deliveries` and sets the state `ready` with its size and time.
- [ ] AC-015 `[auto]`: The zip holds exactly the delivered photos: a photo that was not chosen, or a photo still processing or removed, is never added (test with a gallery of mixed photos).
- [ ] AC-016 `[auto]`: The job streams: it never holds a whole original or the whole zip in memory (tested with a fake storage that fails when a read passes a size limit), and stores the images without recompression.
- [ ] AC-017 `[auto]`: A rerun of the job for an order whose zip is `ready` changes nothing; a rerun after a crash half-way replaces the unfinished blob (the zip is written under its final name only when complete).
- [ ] AC-018 `[auto]`: A failure sets the state `failed` with a reason code after the third try and the message goes to the poison queue; the code is one of a fixed list (`original_missing`, `storage_error`, `unexpected`), never free text, a file name or a URL.
- [ ] AC-019 `[auto]`: While the zip is `preparing`, the gallery page shows that it is being prepared, hides the zip button and refreshes the state by itself (bounded, with a visible "refresh" fallback); single downloads stay available.
- [ ] AC-020 `[auto]`: When the zip is `ready`, **Download all** makes `server` return a read SAS to the zip (valid at most 15 minutes, attachment, a file name from the studio and the session date, not from client data).
- [ ] AC-021 `[auto]`: The zip request follows the same access rules as a single photo: refused without the cookie (AC-005), when not paid (AC-006) and when the gallery is closed (AC-007); the zip of one booking can never be requested through another booking's link.
- [ ] AC-022 `[auto]`: When the zip is `failed`, the page says so, offers single downloads and gives the studio contact; no Download all button.
- [ ] AC-023 `[auto]`: The admin booking page shows the zip state and its reason code; **Build the zip** (named **Build the zip again** when the state is `failed`) appears for a paid order whose zip is `none` or `failed`, requires the admin session, queues one message and sets `preparing`; for `preparing` and `ready` the action is refused and the button is disabled with its reason.
- [ ] AC-024 `[auto]`: A zero-balance order delivers the same way as a paid one (photos downloadable at once, zip queued).

---

### US-003: Delivery email

**As a** client who has paid
**I want to** receive an email with how to get and keep my photos
**So that** I know the photos are ready, until when, and the rules

**Requirements:** F-20 scope (the delivery email gives the close date, the advice to back up and the gallery rules); idea decisions 14 and 30

#### Acceptance Criteria

- [ ] AC-025 `[auto]`: When the order becomes paid, one email is sent to the booking's client address from the shared paid path, in the booking's language, from the seeded `delivery` email text in the database (English and Spanish).
- [ ] AC-026 `[auto]`: The email holds the gallery link, the close date (in America/Chicago, formatted for the booking's language), the number of delivered photos, the advice to back up, and a link to the gallery rules; it never holds the password or a download SAS.
- [ ] AC-027 `[auto]`: The email is sent once per order: a repeated webhook, a repeated zero-balance confirm or a retry never sends a second one; the order records the send time.
- [ ] AC-028 `[auto]`: A send failure (the email service unavailable, not configured) does not undo the payment or the delivery, is recorded on the order as `delivery_email_failed` with a reason code, and a later retry of the paid path sends it.
- [ ] AC-029 `[auto]`: The admin booking page shows whether the delivery email was sent, and **Resend the delivery email** (admin session required) sends it again and records the time; it is refused for an order that is not paid.
- [ ] AC-030 `[auto]`: The email text is edited at Content → Emails like the others; a database seeded before F-20 without the `delivery` text still delivers: the send is recorded as failed (`text_missing`) and does not block payment. The seed adds the English and Spanish texts.
- [ ] AC-031 `[device]`: The delivery email arrives on a real mailbox in English and in Spanish, reads correctly on a phone and its links open the gallery and the rules.

---

### US-004: Unpaid photos are never reachable

**As the** photographer
**I want to** be sure a photo can only be downloaded after it is paid for
**So that** the studio's work is not given away

**Requirements:** F-20 scope (unpaid photos are never reachable at full size); architecture decision 3

#### Acceptance Criteria

- [ ] AC-032 `[auto]`: Before payment (selecting, awaiting payment) no function of `server` and no route of `web` returns a URL, SAS or bytes of an original to the client; the preview list is unchanged from F-18.
- [ ] AC-033 `[auto]`: A delivered photo is identified by the order's delivered list, not by a client-supplied flag; a request that names extra photo ids, a path, `..` or another booking's id never widens what is returned.
- [ ] AC-034 `[auto]`: The `originals` and `deliveries` containers stay private: the infrastructure test fails if either has public access, and the zip job reads only `originals` and writes only `deliveries` in code. The identities keep the account-wide Storage Blob Data Contributor and queue roles of F-15 and F-17; narrowing them to container scope is not part of F-20.
- [ ] AC-035 `[auto]`: No response, log line, queue message, error or job output holds a file name, a SAS URL, a token, an email address or a name (tested with sentinel values).
- [ ] AC-036 `[device]`: With real storage, a link copied from a download works once opened, stops working after its expiry, and an original's plain blob URL (without SAS) answers 404/403.

---

### US-005: The gallery page after payment

**As a** client who has paid
**I want to** see clearly what I can download, until when, and to back up
**So that** I do not lose my photos

**Requirements:** F-20 scope (the gallery shows each paid photo at full size, and a zip, until the gallery closes); idea decision 14

#### Acceptance Criteria

- [ ] AC-037 `[auto]`: After payment the gallery page shows the close date, the back-up advice (from the `gallery` page text of F-18), the link to the gallery rules, a Download all area (state by D5) and the photo grid with a Download button on each delivered photo.
- [ ] AC-038 `[auto]`: The page states that the downloaded files have no watermark and that the photos shown are previews (D7).
- [ ] AC-039 `[auto]`: The selection controls and the Pay button of F-19 are gone once the order is paid; a delivered gallery offers no selection change (F-19 D8 unchanged).
- [ ] AC-040 `[auto]`: A photo that was not chosen shows as before payment (a preview, no download, marked "not included"), or is hidden when the studio setting hides it; the page text says what is included. [Decision in UX: shown as not included.]
- [ ] AC-041 `[auto]`: Texts come from `en.json` and `es.json` with the same keys; Spanish uses "usted"; every button has an accessible name; a failed download shows an error banner and the page stays usable; all states (preparing, ready, failed, photo missing, closed, not paid) have a text.
- [ ] AC-042 `[device]`: On a phone, Download saves the original file (not a preview, not opened in a tab), the zip downloads on a mobile connection, and buttons are at least 44 px.
- [ ] AC-043 `[device]`: Walkthrough in local test mode: select, pay, the gallery shows downloads, the zip becomes ready after `func start`, the email is received, the zip opens and holds only the chosen photos at full size without a watermark.

---

### US-006: Where it lives

**As a** developer
**I want to** place the work in the right workspaces
**So that** the boundaries of the architecture hold

**Requirements:** F-20 "Where: `web`, `jobs`, `server`, `infra`"

#### Acceptance Criteria

- [ ] AC-044 `[auto]`: Rules (is a photo downloadable now, zip states and their legal changes, the zip entry names, the delivered list, the window) are pure functions in `core` with the time passed in; `server` issues SAS, queues and sends mail; the route handlers in `web/app/api/*` only wrap read and change functions; the lint boundaries pass.
- [ ] AC-045 `[auto]`: The zip job is registered in `jobs` as a queue trigger (`delivery-zip`) with a built-entry test as for the other jobs; the Bicep templates declare the `deliveries` container, the `delivery-zip` queue and its poison queue, and the app settings (the roles stay account-wide, AC-034; checked offline by the infra tests).
- [ ] AC-046 `[auto]`: Local runs work with Azurite: `DELIVERY_QUEUE_CONNECTION` (and the blob connection of F-17) are read from `.env.local` and `local.settings.json`; without the queue setting the app runs, single downloads work, the zip stays `preparing` with a note on the admin page that the queue is not set up. `infra/README.md` and `CLAUDE.md` setup notes describe the new settings.

---

## Requirement Coverage

| Requirement | Covered by |
|---|---|
| After payment the gallery shows each paid photo at full size, without the watermark | AC-001, AC-002, AC-037, AC-038, AC-040, AC-042 |
| ... and a zip of all of them | AC-012, AC-013, AC-014, AC-015, AC-016, AC-017, AC-018, AC-019, AC-020, AC-022, AC-023, AC-024, AC-043 |
| ... until the gallery closes | AC-007, AC-008, AC-021 |
| Each download is a short-lived link | AC-002, AC-003, AC-010, AC-020, AC-036 |
| The delivery email gives the close date, the advice to back up and the gallery rules | AC-025, AC-026, AC-027, AC-028, AC-029, AC-030, AC-031, AC-037 |
| Unpaid photos are never reachable at full size | AC-004, AC-005, AC-006, AC-015, AC-032, AC-033, AC-034, AC-035 |
| Where: `web`, `jobs`, `server`, `infra` | AC-044, AC-045, AC-046 |
