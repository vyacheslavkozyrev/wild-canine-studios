# User Stories — Holiday mini sessions (F-12)

Feature entry: `spec/documents/features.md` → F-12
Requirements owned by this feature: the F-12 scope items listed in **Requirement Coverage**; the holiday offer place left by F-06 AC-009; the free-slot read for the booking form (consumed by F-14).

Decisions from Specify (owner, 2026-12-07):

- **D1 — A window locks while a request depends on it (amended 2026-12-08).** A holiday date has one or more time windows (D3). A window whose session is held or booked cannot be changed or removed; the other windows of the date can be edited, added or removed. A date with at least one held or booked session cannot be deleted or unpublished. Its date can't change while any session is held or booked; its delivery date, and the closing and reopening of free and closed sessions, stay editable. Changing a free or closed window rebuilds only that session, free; a window saved unchanged keeps its state (closed stays closed).
- **D2 — The public offer is every upcoming published date.** The home page and the services page show one band listing every published holiday date that has not passed (its day, Chicago time) in date order, and the latest delivery date among them, with a "Book a holiday mini" link to the booking page. A date disappears after its day; with no such date nothing is shown (no heading, no empty box). A date with no free slot is still listed.
- **D3 — A holiday date has several time windows; each window is one session (amended 2026-12-08).** The photographer enters one or more windows per date (start and end time, `HH:MM`); each window is one bookable session whose length is the window's own length. There is no fixed or editable slot length (`DEFAULT_SLOT_MINUTES` is retired for holidays). A window's end is after its start and windows of one date may not overlap (they may touch); a window's start time identifies its session. Windows are kept in time order.
- **D4 — New dates start unpublished.** A date is added as a draft; the photographer publishes it when ready. Only published dates are public and only published dates can hold slots (`holdSlot`, F-04).
- **D5 — Sessions come from `core`.** `buildHolidayDate` (changed to build one session per window) and `setSlotStatus` (F-04) make and change sessions; F-12 adds the persistence, the admin and the public read. Held and booked sessions are set by F-14 onwards; F-12 shows them but the photographer cannot set them by hand.
- **D6 — Admin follows F-11.** One "Holiday dates" section (`/admin/holidays`, replacing its "not available yet" page): the list, a date page (`/admin/holidays/<id>`) and an add page (`/admin/holidays/new`). Forms behave as F-11's (labels, field errors, "Saving…", saved message, leave warning). The admin area is English only.

## Out of Scope

- Holding, booking and freeing slots by a request, a paid deposit, a decline or an expiry, and the free-slot choice in the booking form (F-14 onwards); F-12 provides the read function and the stored status.
- Showing which request holds or booked a slot (there are no bookings yet; F-14 and the requests section).
- A slot length or a fixed length for all sessions (D3): each window sets its own length; splitting a window into several sessions.
- Editing the Holiday mini service's price, length and photos (F-11).
- Announcement email or social posts.
- Concurrency control between two editors: the last save wins (one photographer).
- A Spanish admin interface (F-08 D3).

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-12 AC-003`).

### US-001: Holiday dates are stored and validated

**As a** developer
**I want** holiday dates saved in the database through repositories, change functions and read functions
**So that** the admin and the public pages share one checked source

**Requirements:** F-12 dates and slots; architecture decision 30; D1, D3, D4, D5

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: `core` exports a Zod schema for a holiday date input (date, delivery date, published, and a list of one or more windows, each with a start time and an end time; `YYYY-MM-DD` and `HH:MM`) that rejects an invalid or impossible date or time, a window whose end is not after its start, two windows of the date that overlap, no window at all, and a delivery date before the date, each with the field's path (the window's index and field) and code and never the value; the stored `HolidayDate` has a schema too.
- [ ] AC-002 `[auto]`: A holiday repository (Cosmos DB in `server`, in-memory for tests, the same contract tests) lists all dates in date order, reads one by id, saves one and deletes one; `server` holds the only code that uses it for holidays, through read and change functions.
- [ ] AC-003 `[auto]`: `saveHolidayDate` builds one session per window with `buildHolidayDate` for a new date (all free, published false unless given), and for an edit applies D1: a window with a held or booked session that is changed or removed, or a change of the date while any session is held or booked, is refused (`schedule_locked`); a delivery date change is kept; a window saved unchanged keeps its state, and a new or changed free or closed window is built free. A refused change writes nothing and calls no revalidation; a successful one revalidates the holiday tags.
- [ ] AC-004 `[auto]`: `deleteHolidayDate` and unpublishing a date are refused (`has_held_or_booked_slots`) while any slot is held or booked, and otherwise succeed; an unknown id answers `not_found`.
- [ ] AC-005 `[auto]`: Two dates cannot share a calendar day (`date_taken`, on the date field); a date in the past can still be saved (to correct or keep a record) but is never shown on the public pages.
- [ ] AC-006 `[auto]`: A change function to close a free session and one to reopen a closed session call `setSlotStatus`; closing a held or booked session, or setting one to `held` or `booked` by hand, is refused (`slot_change_invalid` or `slot_not_closable`); an unknown start time is refused (`invalid_time`).
- [ ] AC-026 `[auto]`: The admin routes — save a date, delete a date, close or reopen a slot — each only wraps its change function: without an admin session they answer 401 and change nothing (as the F-08 admin routes); a refused value answers 400 with each error's field path and code; `unavailable` answers 503; success answers 200 with the saved data. No route logs a request body.

---

### US-002: Seeing the holiday dates

**As a** photographer
**I want to** see my holiday dates and the state of every slot
**So that** I know what is free, held, booked or closed

**Requirements:** F-12 sees each slot as free, held or booked; D5, D6

#### Acceptance Criteria

- [ ] AC-007 `[auto]`: `/admin/holidays` replaces the F-08 "not available yet" page for Holiday dates and lists every date in date order, each row with the date ("Sat, Dec 5, 2026", linking to `/admin/holidays/<id>`), its windows in time order ("10:00–10:30, 11:00–11:30"), the delivery date, "Published" or "Draft", and the counts of free, held, booked and closed sessions. An "Add a holiday date" link opens `/admin/holidays/new`. With no dates it says "No holiday dates yet." and still offers the link. All labels come from `admin.en.json`.
- [ ] AC-008 `[auto]`: `/admin/holidays/<id>` shows the sessions in time order as a list, each with its time range ("10:00 AM – 10:30 AM") and its state as text ("Free", "Held", "Booked", "Closed"), not by colour alone. An unknown id answers 404.
- [ ] AC-009 `[auto]`: When the dates cannot be read (`unavailable`), the page shows "Couldn't load the holiday dates. Please try again." in place of the list, and no data.

---

### US-003: Adding and editing a holiday date

**As a** photographer
**I want to** add a holiday date with its times and delivery date, and change it
**So that** the offer matches the days I will shoot

**Requirements:** F-12 adds holiday dates (date, one or more time windows each with a start and end time, delivery date); D1, D3, D4, D6

#### Acceptance Criteria

- [ ] AC-010 `[auto]`: `/admin/holidays/new` shows a form with labelled fields: date, delivery date, a "Published" checkbox (unticked), and a list of time windows (start time and end time), starting with one empty window, with "Add a window" to add another and "Remove" on each window when there is more than one; below it a preview "N sessions" computed from the valid windows. Each window's length is shown as text ("30 minutes") when valid.
- [ ] AC-011 `[auto]`: Saving a valid date sends the form to the admin route, which calls `saveHolidayDate`; the page opens `/admin/holidays/<id>` with "Holiday date added." and its sessions, all free. Saving the example (Dec 12, windows 10:00–10:30 and 11:00–11:45, delivery Dec 19) gives two sessions, 10:00–10:30 and 11:00–11:45.
- [ ] AC-012 `[auto]`: A value refused by `core` (a missing or impossible date or time, a window whose end is not after its start, windows that overlap, a delivery date before the date, a day already used) is shown next to its field (for a window, next to that window's fields) as a message from the admin message file, the field gets `aria-invalid="true"` and `aria-describedby`, focus moves to the first wrong field, typed values and windows stay, and nothing is saved.
- [ ] AC-013 `[auto]`: On `/admin/holidays/<id>`, a date with no held or booked session has editable fields and windows; saved with changed windows it shows "Saved." and rebuilt free sessions for the changed windows (the page warns before saving "Changing a window makes its session free again."). In a date with a held or booked session, that window is read-only text with "Locked while a request depends on it." and has no Remove; the other windows stay editable and removable, "Add a window" stays, the date is read-only, and the delivery date and the Published checkbox stay editable (unticking it is refused, AC-004, with "Unpublish is not possible while a session is held or booked.").
- [ ] AC-014 `[auto]`: When a save fails with `unavailable`, the form shows "Couldn't save. Please try again." above the save button, keeps the typed values and shows nothing as saved. While a save is in progress the save button is disabled and says "Saving…".
- [ ] AC-015 `[auto]`: Leaving a form with unsaved edits through "← Holiday dates", a navigation entry, "View site" or "Sign out" first asks "Leave without saving? Your changes will be lost." with "Leave" and "Stay"; with no unsaved edits nothing is asked; closing or reloading triggers the browser's own prompt (as F-11 AC-025).

---

### US-004: Closing slots and removing a date

**As a** photographer
**I want to** close a slot I can't shoot, reopen it, and delete a date I added by mistake
**So that** clients only see times I can work

**Requirements:** F-12 can close a slot; D1

#### Acceptance Criteria

- [ ] AC-016 `[auto]`: Each free slot on the date page has a "Close" button and each closed slot a "Reopen" button, with accessible names that include the time ("Close 10:20 AM"); held and booked slots have none. Pressing one saves through the admin route, shows "Slot closed." or "Slot reopened.", updates the state text, and keeps focus on the same slot's button in its new state. While saving, the buttons are inactive (`aria-disabled="true"`).
- [ ] AC-017 `[auto]`: When closing or reopening fails, the slot goes back to its stored state and "Couldn't save the slot. Please try again." is shown.
- [ ] AC-018 `[auto]`: A "Delete this date" button on a date with no held or booked slot asks "Delete this holiday date? This can't be undone." with "Delete" and "Cancel"; confirming deletes it and returns to the list with "Holiday date deleted."; a date with a held or booked slot shows no delete button, with the note "Can't be deleted while a slot is held or booked."

---

### US-005: The holiday offer on the home and services pages

**As a** visitor
**I want to** see the holiday mini dates when they are on offer
**So that** I can book one before they are gone

**Requirements:** F-12 the home page and the services page show the current holiday offer; D2

#### Acceptance Criteria

- [ ] AC-019 `[auto]`: A read function returns the current offer: the published dates whose day has not passed at the time given by the caller (Chicago time, `core`), in date order, with the latest delivery date among them, or nothing when there are none. It reads no clock itself; draft dates and past dates are never returned.
- [ ] AC-020 `[auto]`: The home page fills the place left by F-06 AC-009, between the intro and "Our work", with a band: a heading ("Holiday mini sessions"), the dates in the language of the page ("Saturday, December 5 · Saturday, December 12"), each with its time windows ("10:00–10:30, 11:00–11:45"), "Photos delivered by December 19", and a "Book a holiday mini" link to the booking page of the same language. Without an offer the home page is as before: no heading, no empty box.
- [ ] AC-021 `[auto]`: The services page shows the same band above the Holiday mini service, built from the same component and texts; without an offer it shows nothing extra. The texts come from `en.json` and `es.json` (same keys, Spanish with "usted"); dates are formatted for the language.
- [ ] AC-022 `[auto]`: When the holiday dates cannot be read, both pages render without the band and without an error message, and the rest of the page is unchanged. The band adds no more than the offer's own text to the page's structured data and title.
- [ ] AC-023 `[auto]`: A saved change to a holiday date revalidates the home and services pages in both languages, so the band shows the change on the next request (F-07 AC-013); in development nothing is cached.

---

### US-006: Free slots for the booking form

**As a** developer
**I want** a read function that lists the free slots of the current offer
**So that** F-14's booking form can offer them

**Requirements:** F-12 the booking form offers the free slots for the Holiday mini (F-14); D2, D5

#### Acceptance Criteria

- [ ] AC-024 `[auto]`: A read function returns, for the current offer's dates, each date's id, day and its free sessions (start time and end time of the window), in order, leaving out held, booked and closed sessions and any session whose start has passed at the time given by the caller; a date with none is omitted from the result. It returns no client data.

---

### US-007: Seeing it work

**As a** photographer
**I want** a holiday date I add to appear on the real site
**So that** I can trust the offer

**Requirements:** F-12 admin and public; D2

#### Acceptance Criteria

- [ ] AC-025 `[device]`: With the emulator seeded and the web app running (`CLAUDE.md` Setup), signed in as the admin: add Dec 12, 2026 with two windows (10:00–10:30 and 11:00–11:45), delivery Dec 19, leave it as a draft and check the public home page shows no band; publish it, reload the home and services pages in English and Spanish (no restart): the band shows the date, both windows and delivery date in each language; close one session and check the date page shows it Closed; remove the second window, save and check one session is left; unpublish and check the band disappears. Delete the test date afterwards.

---

## Requirement Coverage

| Requirement | Covered by |
|---|---|
| F-12 holiday dates stored with date, one or more time windows (each one session), delivery date | AC-001, AC-002, AC-003, AC-005, AC-010, AC-011 |
| F-12 sessions built from the windows | AC-003, AC-011, AC-013 |
| F-12 the photographer sees each slot as free, held or booked | AC-007, AC-008, AC-009 |
| F-12 can close a slot (and reopen it) | AC-006, AC-016, AC-017 |
| F-12 adding, editing, deleting and publishing dates | AC-003, AC-004, AC-010 to AC-015, AC-018 |
| F-12 home page shows the current holiday offer, nothing when none is | AC-019, AC-020, AC-022, AC-023 |
| F-12 services page shows the current holiday offer | AC-019, AC-021, AC-022, AC-023 |
| F-12 booking form offers the free slots (read for F-14) | AC-024 |
| F-12 changes through server change functions and thin admin routes (decision 30) | AC-002, AC-003, AC-004, AC-006, AC-026 |
| F-12 changes live without a deploy | AC-023, AC-025 |
| F-12 forms keep typed changes | AC-014, AC-015 |
