# User Stories — Gallery closing, restoring and retention (F-21)

Feature entry: `spec/documents/features.md` → F-21
Requirements owned by this feature: the F-21 scope items (see Requirement Coverage); idea decisions 14 (60-day window, back-up advice), 15 (restoring a closed gallery, one-year storage), 30 (gallery rules); architecture decisions 8 (closing and retention by a daily job), 16 (restoring is paid online), 45 D4 (a closed gallery shows only a notice until this feature), 47 D8 (the zip is deleted with the originals)

## Decisions (Specify, 2026-12-17)

- **D1 Closing:** a daily timer job in `jobs` closes every gallery whose effective close time has passed (`reopenedUntil` if set, else `closesAt`) and whose booking is `gallery_open` or `delivered`: the booking moves to `closed` and the time is recorded. Access never depends on the job: F-18 and F-20 already refuse by the dates, so a gallery is closed to the client from the instant its window ends, even if the job has not run.
- **D2 Restoring (owner, 2026-12-17):** the client pays directly from the closed page, with the link only, no password and no request to the studio. The page shows no photo. Restoring is offered only while the photos are still stored (before `deleteAfter`, not purged). The fee is the studio setting (restoring fee, $20 at launch); Stripe Checkout with payment kind `restoring`; the payment changes state only on the verified webhook (architecture decision 16).
- **D3 Reopening:** on the verified webhook the gallery reopens until the end of the day (Chicago) `reopenDays` (14) after the payment, never past `deleteAfter`; the booking returns to its state before closing (`delivered` if the order was paid, else `gallery_open`). The password and link are unchanged; the client enters the same password. Restoring may be repeated (owner, 2026-12-17): each restoring payment reopens again, with no limit on the count, until the storage period ends.
- **D4 Late payment:** a restoring payment that is verified after the photos were deleted, or for a gallery that is open at that moment, is recorded, changes no gallery date and is shown to the admin as "needs a refund" (the refund itself is made by the admin on Stripe; the page only flags it). A second event for the same Checkout Session changes nothing.
- **D5 Retention:** the same daily job, for every gallery past `deleteAfter` (365 days after publishing), deletes the originals, the previews and the zip from storage, marks the photos deleted and moves the booking to `expired`. Booking, order, payment and photo records and the signed releases (the `agreements` copies) stay. The job is idempotent and resumable: a blob already missing counts as deleted; one gallery that fails never stops the others and is retried the next day.
- **D6 Reminders (owner, 2026-12-17):** two emails to the client, in the booking's language, texts in the database (Content → Emails): a **closing reminder** 7 days before the effective close time, and a **deletion reminder** 30 days before `deleteAfter` for a closed gallery. Each is sent at most once per close or deletion date (a restore that moves `reopenedUntil` earns a new closing reminder), is recorded on the gallery, and a send failure never stops the job. A reminder whose time has already passed when the job first sees it is not sent. The emails carry the gallery link (never the password) and, for the deletion reminder, the restoring offer.
- **D7 Time:** every date comes from the clock passed into `core`: end of the day in Chicago, with the daylight-saving change handled; `core` reads no clock.
- **D8 Admin:** the admin sees, per session, when the gallery closes, when it reopened until, when the photos are deleted and what state it is in (open, closed, restored, photos deleted). No admin action closes, restores or deletes by hand in this feature.
- **D9 Privacy:** no log line, message or error holds a name, email address, token, password, file name or SAS URL; the job logs counts and ids only.

## Out of Scope

- Reviews and the review invitation (F-22); the dashboard list of galleries closing in the next 30 days (F-23, it reads the dates this feature keeps).
- A request-and-approve restore flow, or a restore that asks the studio first.
- Admin buttons to close early, restore free of charge, extend a window or delete photos by hand.
- Deleting booking, order or payment records or the signed releases, or any right-to-erasure tool.
- Automatic refunds of a late restoring payment (the admin refunds it, D4); a changeable restoring price per booking.
- Recovering photos after deletion, storage lifecycle rules, and any change to prices (F-11 owns the fee setting).
- A per-client reminder setting, and reminders by anything other than email.

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-21 AC-003`).

### US-001: A daily job closes galleries

**As a** studio owner
**I want to** galleries close by themselves 60 days after publishing
**So that** the open window is kept without my doing anything

**Requirements:** F-21 scope (a daily job closes galleries 60 days after publishing)

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: A rule in `core` returns the galleries to close from the list and the time passed in: those in `gallery_open` or `delivered` whose effective close time (`reopenedUntil`, else `closesAt`) is at or before now; none that are still open, already `closed`, `expired` or not published.
- [ ] AC-002 `[auto]`: Table-driven on the window edge: a gallery is open one millisecond before its close time and closed at it (the same edge as the download rule of F-20).
- [ ] AC-003 `[auto]`: Closing moves the booking to `closed` through the booking state machine, records the closing time, and leaves the order, the photos and the stored files unchanged.
- [ ] AC-004 `[auto]`: Running the job twice, or with a gallery already closed, changes nothing the second time and raises no error.
- [ ] AC-005 `[auto]`: A failure on one gallery (a write error) is recorded as a count, does not stop the other galleries, and the failed one is picked up by the next run.
- [ ] AC-006 `[auto]`: The job is registered in `jobs` as a daily timer trigger; a built-entry test loads it as for the other jobs; it takes the time from a clock passed in and does not read one inside `core`.
- [ ] AC-007 `[auto]`: A gallery whose window has ended but which the job has not yet closed is already refused by the gallery page, selection, payment and download (the dates decide, not the stored state).

---

### US-002: A closed gallery explains how to restore it

**As a** client whose gallery has closed
**I want to** see what happened and how to get my photos back
**So that** I know the fee, that it is not guaranteed, and that I should have backed up

**Requirements:** F-21 scope (the gallery page then explains how to ask for restoring, the fee and that it is not guaranteed); idea decisions 14, 15, 30

#### Acceptance Criteria

- [ ] AC-008 `[auto]`: The link of a closed gallery opens the closed page without asking for the password and shows no photo, no preview URL and no download link.
- [ ] AC-009 `[auto]`: While the photos are still stored, the closed page says the gallery has closed, shows the restoring fee from the studio setting (not a literal), that the gallery reopens for the number of days of the setting, that restoring is not guaranteed, and the back-up advice, and has a Pay button.
- [ ] AC-010 `[auto]`: Once the photos are deleted (past `deleteAfter`, or purged), the page says the photos are no longer stored, shows no fee and no Pay button, and says how to contact the studio.
- [ ] AC-011 `[auto]`: The page text comes from the database (the `gallery` page text, edited at Content → Pages) with the fee and days as placeholders; the interface labels are in `en.json` and `es.json` with the same keys; the page uses the booking's language.
- [ ] AC-012 `[auto]`: A wrong or unknown link token answers the same not-found page as before and says nothing about closing or restoring.
- [ ] AC-013 `[device]`: On a phone the closed page reads clearly, the Pay button is at least 44 px high, and the fee, the "not guaranteed" line and the back-up advice are visible without scrolling past the button.

---

### US-003: Pay the restoring fee

**As a** client of a closed gallery
**I want to** pay the restoring fee online
**So that** my gallery reopens

**Requirements:** F-21 scope (reopens for 14 days when the client pays the restoring fee through Stripe); architecture decision 16

#### Acceptance Criteria

- [ ] AC-014 `[auto]`: Pay starts a Stripe Checkout session for exactly the restoring fee in cents of the studio setting, read on the server (never sent by the browser), with the payment kind `restoring`, the booking id in the metadata, the booking's language and success and cancel addresses on the site's own origin.
- [ ] AC-015 `[auto]`: Pay is refused, and no Stripe call is made, when the gallery is open, `expired`, past `deleteAfter`, purged, or when payments are not set up (the page then says so); the fee is never read from a request.
- [ ] AC-016 `[auto]`: A client who presses Pay twice, or opens two tabs, gets one open Checkout session for the booking (the earlier unpaid one is reused or voided); a second session never leads to two reopenings.
- [ ] AC-017 `[auto]`: Returning from Checkout shows "your payment is being confirmed" while the gallery is still closed, never "reopened" from the return address alone; the page refreshes by itself until the webhook has reopened it, then shows the password page.
- [ ] AC-018 `[auto]`: Returning from the cancel address shows the closed page again with no payment recorded and no change to any date.
- [ ] AC-019 `[auto]`: The money amount is an integer number of cents, computed or read only through `core` and the pricing settings; `server` only passes it to Stripe.
- [ ] AC-020 `[device]`: With a Stripe test card the whole restore works on a phone: closed page, Checkout, return, the confirmation notice, then the password page.

---

### US-004: The verified payment reopens the gallery

**As a** client
**I want to** my gallery to reopen as soon as my payment is confirmed
**So that** I can download my photos again

**Requirements:** F-21 scope (a closed gallery whose photos are still stored reopens for 14 days when the client pays the restoring fee, payment kind `restoring`, on the verified webhook)

#### Acceptance Criteria

- [ ] AC-021 `[auto]`: A rule in `core` returns the new `reopenedUntil` for a payment time: the end of the day (Chicago) `reopenDays` after the payment, capped at `deleteAfter`; table-driven including the daylight-saving change dates, a payment on the last day before `deleteAfter`, and a payment at exactly midnight.
- [ ] AC-022 `[auto]`: On a verified `checkout.session.completed` of kind `restoring` for a closed gallery with its photos stored, the payment is recorded (kind `restoring`, amount, Stripe ids), `reopenedUntil` is set, and the booking returns to `delivered` if the order was paid, else `gallery_open`.
- [ ] AC-023 `[auto]`: The state changes only on the verified webhook: the Checkout return address, an unsigned request, a request with a bad signature, or a session whose kind is not `restoring` changes no gallery date.
- [ ] AC-024 `[auto]`: The same Stripe event or the same Checkout Session id delivered twice records one payment and reopens once (idempotent).
- [ ] AC-025 `[auto]`: After reopening, the client enters the same password and sees the gallery as before the closing (selection, order and, for a paid order, the downloads and the zip are as they were); the unlocked cookie lasts no longer than the new close time.
- [ ] AC-026 `[auto]`: A second restoring (the gallery closed again and the photos still stored) reopens again for the same number of days, never past `deleteAfter`; there is no limit on the count.
- [ ] AC-027 `[auto]`: A verified restoring payment for a gallery that is open at that moment, or whose photos were deleted, is recorded, changes no date or state, and is flagged on the admin booking page as "needs a refund" with the amount.
- [ ] AC-028 `[auto]`: A refund of a restoring payment (existing admin refund, `refund.*` webhook events) is recorded as for other payments and does not close a reopened gallery.
- [ ] AC-029 `[auto]`: No log line, error or stored history entry holds the password, the link token, an email address or a name; the history shows only "restored" with the time and the payment id.

---

### US-005: Retention deletes the photos

**As a** studio owner
**I want to** the originals, previews and zips to be deleted when the storage period ends
**So that** the studio keeps no photos longer than it said, and storage stays within the budget

**Requirements:** F-21 scope (the job deletes the originals, previews and zips when the storage period ends; the records and the signed releases stay); idea decision 15

#### Acceptance Criteria

- [ ] AC-030 `[auto]`: A rule in `core` returns the galleries whose `deleteAfter` is at or before the time passed in and whose photos are not yet marked deleted; none before the edge (table-driven on the edge); a gallery that is open or reopened is included once its `deleteAfter` has passed, since `reopenedUntil` never passes `deleteAfter`.
- [ ] AC-031 `[auto]`: For each such gallery the job deletes every original, every preview and the zip of that booking from storage, marks each photo deleted, clears the zip state, and moves the booking to `expired`; the order of steps leaves the gallery retryable if it fails midway.
- [ ] AC-032 `[auto]`: Booking, order, payment and photo records stay, and the signed release and its PDF copy (the `agreements` store) are never touched by the job.
- [ ] AC-033 `[auto]`: A blob that is already missing counts as deleted; a second run over the same gallery changes nothing and raises no error.
- [ ] AC-034 `[auto]`: A storage error on one gallery leaves it retryable, is recorded as a count, and does not stop the other galleries; a photo not deleted yet keeps its record unmarked so the next run deletes it.
- [ ] AC-035 `[auto]`: After deletion no download, no preview URL and no zip link is issued for the booking, even to a client holding the link and the password, and the closed page says the photos are no longer stored (AC-010); the same holds if the job has not run yet but `deleteAfter` has passed.
- [ ] AC-036 `[auto]`: The job deletes only blobs of the galleries it selected (by the booking's own prefix or ids); a test with two bookings proves the other booking's blobs remain.
- [ ] AC-037 `[auto]`: The log of a run holds only counts and booking ids, never a file name, SAS URL, name or address.

---

### US-006: Reminders before closing and before deletion

**As a** client
**I want to** be warned before my gallery closes and before my photos are deleted
**So that** I can download them or restore the gallery in time

**Requirements:** F-21 scope, extended by the owner on 2026-12-17 (the gallery rules say clients should back up their photos)

#### Acceptance Criteria

- [ ] AC-038 `[auto]`: A rule in `core` returns the galleries due a closing reminder (the effective close time is within 7 days, still in the future, not yet reminded for that close time) and the galleries due a deletion reminder (`closed`, `deleteAfter` within 30 days, still in the future, not yet reminded); table-driven on both edges.
- [ ] AC-039 `[auto]`: The closing reminder email is sent in the booking's language from the database text (Content → Emails) with the gallery link (never the password), the close date, the back-up advice and the rules link; the deletion reminder has the deletion date and the restoring offer with the fee from the setting.
- [ ] AC-040 `[auto]`: Each reminder is sent at most once per close date and once per deletion date; a rerun of the job, or two overlapping runs, never send a second; a restore that moves `reopenedUntil` allows a new closing reminder for the new date.
- [ ] AC-041 `[auto]`: A gallery already past the time of a reminder when the job first sees it (a late publish, a missed run, a restoring that gives fewer than 7 days) gets no reminder for it.
- [ ] AC-042 `[auto]`: A send failure is recorded on the gallery with a reason code and does not stop the job or the closing and deletion; the next run tries a failed reminder again while its time has not passed. Without the email connection the job runs and records `not_configured`.
- [ ] AC-043 `[auto]`: The two reminder texts are seeded in English and Spanish with their placeholders; an older database without them records the send as `text_missing` and does not block the job; the admin edits them at Content → Emails.
- [ ] AC-044 `[auto]`: No reminder is sent for a booking that is `expired`, cancelled or has no published gallery.

---

### US-007: The admin sees the dates

**As a** studio owner
**I want to** see when each gallery closes and when its photos are deleted
**So that** I know what is open, what is closed and what is about to go

**Requirements:** F-21 scope (the admin area shows each session's close and deletion dates)

#### Acceptance Criteria

- [ ] AC-045 `[auto]`: The admin booking photos page shows the published date, the close date, the reopened-until date (when set), the deletion date, and a status: open, closed, restored (open after a restoring), or photos deleted; dates are shown as the end of the day in Chicago.
- [ ] AC-046 `[auto]`: The page lists the restoring payments of the booking (amount, time, status) and flags one that "needs a refund" (AC-027); the reminder history (kind, time, sent or failed with the reason code) is shown without any email address.
- [ ] AC-047 `[auto]`: The admin bookings list shows the close and deletion dates or the status for each session with a gallery; a booking without a published gallery shows none.
- [ ] AC-048 `[auto]`: The admin pages for a booking with deleted photos show no photo, no preview URL and no download action, and say that the photos were deleted on the date.
- [ ] AC-049 `[auto]`: The pages are in English only (`admin.en.json`), read the data through read functions (not a repository), and need the signed-in admin.

---

### US-008: Where it lives

**As a** developer
**I want to** place the work in the right workspaces
**So that** the boundaries of the architecture hold

**Requirements:** F-21 "Where: `jobs`, `web`, `server`, `core`"

#### Acceptance Criteria

- [ ] AC-050 `[auto]`: The rules (which galleries close, the reopening date, which are deleted, which reminders are due, the allowed state changes and the status for the admin) are pure functions in `core` with the time passed in; `server` deletes blobs, writes documents, calls Stripe and sends mail; the route handlers in `web/app/api/*` only wrap change functions; the lint boundaries pass.
- [ ] AC-051 `[auto]`: The timer is declared in `jobs` with a schedule from an app setting (daily, in UTC), with a built-entry test; the Bicep templates and `infra/README.md` describe it and the roles it needs (checked offline by the infra tests); `CLAUDE.md` setup notes and `architecture.md` (the section on closing and retention and a decision for this feature) are updated.
- [ ] AC-052 `[auto]`: Local runs work with Azurite and the Cosmos emulator: `func start` lists the timer trigger and the job can be run once on demand (the admin runs no job); a database seeded before F-21 has no reminder texts and the `gallery` page text lacks the restoring placeholders: the notes say to rerun `npm run seed -w @wcs/server` or re-save the texts.

---

## Requirement Coverage

| Requirement | Covered by |
|---|---|
| A daily job closes galleries 60 days after publishing | AC-001, AC-002, AC-003, AC-004, AC-005, AC-006, AC-007 |
| The gallery page then explains how to ask for restoring, the fee and that it is not guaranteed | AC-008, AC-009, AC-010, AC-011, AC-012, AC-013 |
| A closed gallery whose photos are still stored reopens for 14 days when the client pays the restoring fee through Stripe | AC-014, AC-015, AC-016, AC-017, AC-018, AC-019, AC-020, AC-021, AC-022, AC-025, AC-026 |
| ... payment kind `restoring`, on the verified webhook (decision 16) | AC-022, AC-023, AC-024, AC-027, AC-028, AC-029 |
| The job deletes the originals, previews and zips when the storage period ends | AC-030, AC-031, AC-033, AC-034, AC-035, AC-036, AC-037 |
| The records and the signed releases stay | AC-032 |
| The admin area shows each session's close and deletion dates | AC-045, AC-046, AC-047, AC-048, AC-049 |
| Reminders before closing and deletion (owner, 2026-12-17) | AC-038, AC-039, AC-040, AC-041, AC-042, AC-043, AC-044 |
| Where: `jobs`, `web`, `server`, `core` | AC-050, AC-051, AC-052 |
