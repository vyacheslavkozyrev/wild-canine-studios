# User Stories — Booking request (F-14)

Feature entry: `spec/documents/features.md` → F-14
Requirements owned by this feature: the F-14 scope items (see Requirement Coverage)

## Decisions (Specify, 2026-12-10)

- **D1 Date and time:** for Gotcha Day and Standard each preferred choice is a calendar date plus a time-of-day band (morning, midday, afternoon, golden hour); the photographer agrees the exact time on approval. One to three choices, all different. A date is today or later (studio time, America/Chicago) and at most 180 days ahead.
- **D2 Location:** one required free-text field (address or park name, at most 200 characters) with the service-area note beside it from the studio settings; no check against the area (idea decision 20). The text is never logged or published.
- **D3 Release gap:** the form works without the rules and release section. F-15 adds it to the same form and makes it required. A request stored by F-14 has no release.
- **D4 Limits:** one to 5 pets; a honeypot field and a limit of 5 requests per hour per address (architecture decision 13); an identical request repeated within 10 minutes gets the same receipt page with no second booking, hold or email.
- **D5 Holiday mini:** the client picks one free slot of a published holiday date; the slot is held in the same step that stores the request. If the slot is taken meanwhile, nothing is stored and the form asks for another slot.
- **D6 Storage:** `core` validates the request and builds the terms from the service and pricing settings in force (never from the client); a booking repository is added in `server` (the `Booking` entity of F-04 exists; the request's date-plus-band choices extend it if needed, recorded in `architecture.md` §3).
- **D7 Emails:** the receipt to the client uses the existing `booking-received` message (in the request's language); the photographer's notification uses `new-booking-request`. A failed send never loses the request.

## Out of Scope

- The session rules, the release choice, partner sharing, the signature, the child's guardian role, other adults' names and the signed copies (F-15).
- Approving or declining, the deposit and its payment link, expiring unpaid requests (F-16).
- Referral shares and the referred-bookings read (F-19 fills them; F-14 only records the code and the discount rate on the booking).
- Checking the session location against the service area; Cloudflare Turnstile (added only if spam gets through); SMS and calendar sync.
- Online print orders (a prints quote request is a note).
- Admin list of requests (F-16).

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-14 AC-003`).

### US-001: Open the form and choose a service

**As a** visitor
**I want to** open the booking form in English or Spanish and choose a service
**So that** I can request a session without writing first

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: the form is served at `/book` in English and in Spanish (`/es/book`) with every label, hint, error and the page title from the message files, the two files having the same keys.
- [ ] AC-002 `[auto]`: the service choice lists the active services with name and price from the database, in the page language, in the services' sort order; inactive services are not offered.
- [ ] AC-003 `[auto]`: the booking buttons of the site (header, home, services) lead to the form; a `?service=<id>` parameter preselects that service when it is active and is ignored when not.
- [ ] AC-004 `[auto]`: when the database cannot be read, the page shows an error with a retry and no empty form.

### US-002: Propose dates and times

**As a** visitor
**I want to** propose up to three dates with a time of day, or pick one holiday slot
**So that** the photographer can find a time that suits us

#### Acceptance Criteria

- [ ] AC-005 `[auto]`: for Gotcha Day and Standard the form takes one to three choices, each a date and a time-of-day band (morning, midday, afternoon, golden hour); with none, with four, with a repeated date and band, with a past date, or with a date more than 180 days ahead the request is refused with the field's error code.
- [ ] AC-006 `[auto]`: "today" and the 180-day limit are computed in America/Chicago from the time passed in, across a daylight-saving change.
- [ ] AC-007 `[auto]`: for the Holiday mini the form shows only the free slots of published holiday dates, by date, time window and delivery date, and takes exactly one; the free list is read through the holiday read functions.
- [ ] AC-008 `[auto]`: when no holiday slot is free, choosing the Holiday mini shows a message saying so and the submit button is disabled with the reason; the other services are unaffected.
- [ ] AC-009 `[auto]`: a holiday slot that is held, booked, closed, past, on an unpublished or unknown date, or sent with date-and-band choices instead is refused.
- [ ] AC-010 `[auto]`: changing the service in the form switches between the date-and-band choices and the slot list, and keeps what was typed in the other fields.

### US-003: Describe the session, the pets and the contact details

**As a** visitor
**I want to** give the location, my contact details and each pet
**So that** the photographer can prepare

#### Acceptance Criteria

- [ ] AC-011 `[auto]`: the location is required, 1 to 200 characters after trimming; the service-area note from the studio settings (town, state, radius, statement in the page language) is shown beside it.
- [ ] AC-012 `[auto]`: name (1 to 100 characters), a valid email address and a phone number (7 to 20 digits with spaces, dashes, parentheses and a leading `+` allowed) are required; each failure gives its own error code and field path.
- [ ] AC-013 `[auto]`: the form starts with one pet and adds and removes pets up to 5; each pet needs a name (1 to 60), a breed (1 to 60) and an age (1 to 40 characters, free text such as "3 years" or "8 weeks"); with none or six pets the request is refused, and the last pet cannot be removed.
- [ ] AC-014 `[auto]`: behaviour or health concerns and notes are optional, at most 1000 characters each; the notes hint mentions asking for a prints quote.
- [ ] AC-015 `[auto]`: the confirmation "I am 18 or older" is required; a request without it is refused with its error code, and the checkbox is never preticked.
- [ ] AC-016 `[auto]`: the request's language is the page language (`en` or `es`) and an unknown value is refused.
- [ ] AC-017 `[auto]`: the validation messages are shown next to the field, the first error receives focus, every field keeps the typed value, and an error is read out to a screen reader.

### US-004: Give a referral code

**As a** visitor with a referral code
**I want to** see that my code gives 10% off
**So that** I know it was accepted

#### Acceptance Criteria

- [ ] AC-018 `[auto]`: the referral code field is optional; leaving it empty is valid and the booking has no referral.
- [ ] AC-019 `[auto]`: leaving the field with a valid active code shows "10% off" (the percent from the pricing settings) through `checkReferralCode`, without the referrer's name; an unknown or turned-off code shows an error and the form does not submit with it.
- [ ] AC-020 `[auto]`: the submit check repeats the code check on the server; a code that became invalid since the form check refuses the request, and a valid code stores the referrer and the discount percent in force on the booking.
- [ ] AC-021 `[auto]`: the code check is rate limited like the form, treats the code case-insensitively and never logs it.

### US-005: Send the request

**As a** visitor
**I want to** send the request and get a receipt
**So that** I know it arrived and what happens next

#### Acceptance Criteria

- [ ] AC-022 `[auto]`: a valid request is stored with status `requested`, the contact details, pets, concerns, location, choices or the held slot, notes, language, the referral, and the terms built by `core` from the service and pricing settings in force; terms sent by the client are ignored.
- [ ] AC-023 `[auto]`: a request for an unknown or inactive service is refused and nothing is stored.
- [ ] AC-024 `[auto]`: after sending, the page shows a receipt in the page language: the service, the choices or slot, and the next step (the photographer replies by email; the booking is confirmed after approval and the $20 deposit), without a price total that the server did not compute.
- [ ] AC-025 `[auto]`: the receipt email (`booking-received`) is sent to the client in the request's language with the client's name, the first pet's name, the service name and the preferred dates or slot; the notification email (`new-booking-request`) is sent to the studio.
- [ ] AC-026 `[auto]`: when an email cannot be sent (not configured or the sender fails) the booking is still stored, the visitor still sees the receipt, and the failure is logged without the client's data.
- [ ] AC-027 `[auto]`: the submit button is disabled while the request is sent, a second click sends nothing, and an identical request (same email, service and choices) within 10 minutes returns the same receipt without a second booking, hold or email.
- [ ] AC-028 `[auto]`: no log line, error message or email subject carries a name, email, phone, address, pet detail or the referral code.
- [ ] AC-029 `[auto]`: a failed write shows a try-again message, keeps the form, stores no booking and leaves no held slot.

### US-006: Hold the holiday slot

**As a** visitor requesting a Holiday mini
**I want to** have my chosen slot held
**So that** no one else can take it while the photographer decides

#### Acceptance Criteria

- [ ] AC-030 `[auto]`: storing a Holiday mini request sets the slot to held for that booking in the same change as the booking; a stored booking records the holiday date and the slot start.
- [ ] AC-031 `[auto]`: two requests for the same slot at once store one booking and one hold; the second gets the "slot taken" error and the form reloads the free slots with that choice cleared.
- [ ] AC-032 `[auto]`: a held slot no longer appears in the free list of another visitor, and the holiday offer pages show it as taken when F-12 shows it so.
- [ ] AC-033 `[auto]`: a request that fails after the slot was held (write error) frees the slot again.

### US-007: Spam protection

**As the** photographer
**I want to** be spared bots and floods
**So that** the inbox holds real requests

#### Acceptance Criteria

- [ ] AC-034 `[auto]`: a hidden honeypot field that is filled gets the normal receipt page but stores nothing, holds nothing and sends no email; the field is out of the tab order and hidden from assistive technology.
- [ ] AC-035 `[auto]`: the sixth request from one address in an hour is refused with a rate-limit error and a message asking the visitor to try later; the limit is counted per address, resets after the hour and does not store the address in the booking.
- [ ] AC-036 `[auto]`: the HTTP route refuses a body that is not JSON, is over 32 KiB or has unknown fields, with a validation error and no stored data.

### US-008: The form on a phone, accessible

**As a** visitor on a phone
**I want to** fill the form easily
**So that** I can request from my phone

#### Acceptance Criteria

- [ ] AC-037 `[auto]`: every field has a visible label tied to its input; inputs use the right `type`, `autocomplete` and `inputmode` (email, tel, name); the form uses the tokens and breakpoints of the site, with touch targets of at least 44 px below 1024 px.
- [ ] AC-038 `[device]`: on a phone the form is filled and sent in English and in Spanish: the keyboards suit the fields, the date and band choices and the slot list are easy to use, and nothing is cut off.
- [ ] AC-039 `[device]`: a request sent in a real browser against the emulator lands in the database as `requested`, the receipt email arrives (when email is configured) and the studio notification arrives.

---

## Requirement Coverage

| Requirement (scope item of F-14) | Covered by |
|---|---|
| Service | AC-002, AC-003, AC-004, AC-023 |
| Preferred date and time (one to three for Gotcha Day and Standard) | AC-005, AC-006, AC-010 |
| One free slot for the Holiday mini | AC-007, AC-008, AC-009, AC-030, AC-031, AC-032, AC-033 |
| Session location with the service-area note | AC-011 |
| Client name, email and phone | AC-012 |
| One or more pets, each with name, breed and age | AC-013 |
| Behaviour or health concerns | AC-014 |
| Referral code (valid confirmed with "10% off", unknown shows an error) | AC-018, AC-019, AC-020, AC-021 |
| Notes, including a request for a prints quote | AC-014 |
| Confirmation of 18 or older | AC-015 |
| Language | AC-001, AC-016, AC-025 |
| Validation | AC-005, AC-012, AC-013, AC-015, AC-017, AC-036 |
| Spam protection | AC-034, AC-035, AC-036, AC-027 |
| The request stored as `requested`, holding the chosen slot | AC-022, AC-029, AC-030 |
| Receipt email to the client | AC-024, AC-025, AC-026 |
| Notification to the photographer | AC-025, AC-026 |
| Privacy of client data | AC-021, AC-028 |
| Form on a phone, accessible | AC-037, AC-038, AC-039 |
