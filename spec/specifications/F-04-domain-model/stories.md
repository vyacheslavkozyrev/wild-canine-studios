# User Stories — Domain model (F-04)

Feature entry: `spec/documents/features.md` → F-04
Requirements owned by this feature: the F-04 scope items S1–S12 and the Specify decisions D1–D6, listed in **Requirement Coverage**; idea decisions 1, 2, 5, 11, 14, 15, 17, 18, 27–29, 31, 33 and 37 as rules in `core`.

Decisions from Specify (owner, 2026-12-03):

- **D1** Request shapes are validated with **Zod** schemas in `core`; each schema also gives its TypeScript type. Zod is recorded in `architecture.md` §5 before code uses it.
- **D2** A booking waits in `awaiting_deposit` at most **48 hours** after approval (setting `depositWaitHours`); then it expires (declined, holiday slot freed).
- **D3** Restoring a closed gallery is **paid through Stripe** (payment kind `restoring`, fee from the settings); the gallery reopens on the verified payment for **14 days** (setting `reopenDays`), never past its deletion date.
- **D4** The photographer can **reschedule** a confirmed booking: reason `client` is allowed once and only at least 48 hours before the agreed time; reasons `weather` and `studio` are always allowed and not counted. Each change is recorded with its date.
- **D5** (proposed by Claude) A percentage of an amount in cents is **rounded half up to the whole cent**. Calendar rules use the studio's time zone, **America/Chicago**; "N days from a date" ends at the end of that calendar day (23:59:59.999 local time), across daylight-saving changes.
- **D6** (proposed by Claude) `core` is pure: functions take the current time and every record they need as arguments and return results; nothing is stored or sent. A rule that fails returns an error result with a stable code (no exceptions for expected failures), and an error never contains the submitted value.

## Out of Scope

- Storing records, repositories and the database (F-03 research, then the features that store each record).
- Stripe Checkout, webhook verification and refunds as calls (F-16, F-19, F-21); `core` only says what is owed or refunded.
- Generating and hashing link tokens and gallery passwords (server code, F-15, F-18, F-22): `core` sees only hashes as opaque strings.
- Emails, PDFs of signed releases, screens and texts of the site (F-05 onwards); the legal texts stay in `policies.md`.
- Portfolio rules beyond the entity type (F-10); service and price editing screens (F-11).
- Spam protection (honeypot, rate limits) on forms: `web` (F-14).
- Client self-service cancellation and rescheduling (F-25); studio sessions (F-24); prints and sales tax (F-26); gift cards and other codes (F-27).

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-04 AC-003`).

### US-001: Entities as shared types

**As a** developer
**I want** every entity of `architecture.md` §3 as a type exported by `@wcs/core`
**So that** `server`, `web` and `jobs` share one definition of each record

**Requirements:** S1

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: `@wcs/core` exports a type for each entity of §3 (`Service`, `PricingSettings`, `Referrer`, `ReferralShare`, `Payout`, `HolidayDate`, `Booking`, `Release`, `SignatureRequest`, `SessionGallery`, `Photo`, `Order`, `Payment`, `Review`, `PortfolioImage`), with every amount of money typed as integer cents and every time as an ISO 8601 string or `Date` passed in, never read from the clock.
- [ ] AC-002 `[auto]`: `Payment.kind` is exactly one of `deposit`, `balance`, `refund`, `restoring`; `Booking.status` is exactly one of the states of US-006; `Review.status` exactly one of `invited`, `submitted`, `published`, `removed`.

---

### US-002: Services and price settings

**As a** developer
**I want** the services and price settings with their rules in `core`
**So that** every page, request and job uses the same prices and limits

**Requirements:** S2

#### Acceptance Criteria

- [ ] AC-003 `[auto]`: The default `PricingSettings` are: deposit 2000, extra photo 1000, referral discount 10 %, restoring fee 2000, delivery 7 days, gallery window 60 days, storage 365 days, deposit wait 48 hours, reopen 14 days.
- [ ] AC-004 `[auto]`: Settings are rejected when an amount is negative or not a whole number of cents, the discount is not a whole percent from 0 to 100, or a number of days or hours is not a positive whole number.
- [ ] AC-005 `[auto]`: The launch services are exported as data: Holiday mini (20 minutes, 5 photos, 10000, holiday dates only), Gotcha Day (45 minutes, 10 photos, 17500, any date) and Standard (60 minutes, 15 photos, 20000, any date), each with an English and a Spanish name and description.
- [ ] AC-006 `[auto]`: A service is rejected when a name or description is empty in either language, the length or photo count is not a positive whole number, or the price is not a positive whole number of cents; and when its price less the referral discount would be below the deposit (so a balance is never negative).
- [ ] AC-007 `[auto]`: A service can be requested only while it is active; a holiday service needs a holiday slot and no preferred times; an any-date service needs preferred times and no slot.

---

### US-003: Order totals

**As a** client (through the site)
**I want** my order total computed one way everywhere
**So that** the price I see is the price I pay

**Requirements:** S3, D5

#### Acceptance Criteria

- [ ] AC-008 `[auto]`: The totals are `service`, `referralDiscount`, `depositCredited`, `extras` and `balance` in cents, with balance = service − referral discount − deposit + extras. Table: Standard, no code, no extras → 20000, 0, 2000, 0, 18000; Standard, 10 %, 3 extras → 20000, 2000, 2000, 3000, 19000; Holiday mini, 10 % → 10000, 1000, 2000, 0, 7000; Gotcha Day, 10 % → 17500, 1750, 2000, 0, 13750.
- [ ] AC-009 `[auto]`: The referral discount is the service price times the rate, rounded half up to the cent (1995 at 10 % → 200; 1994 at 10 % → 199); extras are never discounted.
- [ ] AC-010 `[auto]`: The discount rate used is the one stored on the booking when it was requested; a later change of the setting does not change the totals of that booking.
- [ ] AC-011 `[auto]`: Extras = the number of selected photos above the service's photo count, at the extra photo price; selecting the included count or fewer gives no extras.
- [ ] AC-012 `[auto]`: Totals are rejected for a negative or fractional count or amount.

---

### US-004: Referral codes, shares and payouts

**As the** photographer
**I want** referral codes checked and shares computed by fixed rules
**So that** clients get the right discount and I know what I owe each referrer

**Requirements:** S4

#### Acceptance Criteria

- [ ] AC-013 `[auto]`: A code is compared without case and surrounding spaces (` groomer-10 ` equals `GROOMER-10`); a valid code is 3 to 20 characters of letters, digits and hyphens; a new code that equals an existing referrer's code is rejected as a duplicate.
- [ ] AC-014 `[auto]`: Resolving a code for a request returns the referrer and the current discount rate; an unknown code or the code of an inactive referrer returns the error `referral_code_invalid`; no code returns no discount.
- [ ] AC-015 `[auto]`: The share owed for a booking is the service price after the discount times the referrer's share percent, rounded half up to the cent, and is earned only when the balance is paid; a booking that is declined, cancelled, expired or never paid earns no share.
- [ ] AC-016 `[auto]`: Owed to a referrer = sum of earned shares − sum of payouts; a payout must be a positive whole number of cents and no more than the amount owed.

---

### US-005: Holiday dates and slots

**As the** photographer
**I want** holiday dates split into slots that are free, held, booked or closed
**So that** two clients can never get the same holiday slot

**Requirements:** S5

#### Acceptance Criteria

- [ ] AC-017 `[auto]`: A holiday date is built from one or more time windows on the same day, each with a start and an end time, and gives one session per window, in time order (amended by F-12 2026-12-08; it was back-to-back 20-minute slots). A date is rejected when a window's end is not after its start, windows overlap, there is no window, or the delivery date is before the session date.
- [ ] AC-018 `[auto]`: Slot changes: free → held (a request), held → booked (deposit paid), held → free (declined or expired), booked → free (cancelled by either side), free → closed and closed → free (photographer). Any other change is rejected.
- [ ] AC-019 `[auto]`: A slot cannot be held when it is not free, when its date is not published, or when it starts at or before the current time.

---

### US-006: Booking and order states

**As the** photographer
**I want** one state machine that says which change is allowed, by whom, and what it causes
**So that** bookings, payments and galleries never end up in a state the rules don't allow

**Requirements:** S1, S7, D2, D3, D4

#### Acceptance Criteria

- [ ] AC-020 `[auto]`: These changes are allowed, each only by the named actor: `approve` requested → awaiting_deposit (photographer); `decline` requested or awaiting_deposit → declined (photographer); `expire` awaiting_deposit → declined (system); `depositPaid` awaiting_deposit → confirmed (payment); `photosUploaded` confirmed → in_editing (photographer); `cancelByClient` confirmed → cancelled_by_client (photographer records it); `cancelByStudio` confirmed → cancelled_by_studio (photographer); `publish` in_editing → gallery_open (photographer); `balancePaid` gallery_open → delivered (payment); `close` gallery_open or delivered → closed (system); `restoringPaid` closed → the state before closing (payment); `closeAgain` the reopened state → closed (system); `deleteStorage` closed → expired (system).
- [ ] AC-021 `[auto]`: Every other pair of state and event is rejected with the error `transition_not_allowed` and the state is unchanged (checked for every state and every event); an allowed event from the wrong actor is rejected with `actor_not_allowed`.
- [ ] AC-022 `[auto]`: `approve` needs the client's release and an agreed time in the future (for a holiday booking, the held slot's time) and sets the deposit deadline to approval + `depositWaitHours`; without the client's release it fails with `client_release_missing`. Missing releases of other adults do not block approval.
- [ ] AC-023 `[auto]`: `expire` is allowed only at or after the deposit deadline.
- [ ] AC-024 `[auto]`: Each change returns its effects: hold the slot on request; book the slot on `depositPaid`; free the slot on `decline`, `expire`, `cancelByClient` and `cancelByStudio`; a deposit refund owed on `cancelByStudio`; no refund on `cancelByClient`; a referral share earned on `balancePaid` when the booking has a referrer.
- [ ] AC-025 `[auto]`: A deposit payment that arrives for a booking that is no longer awaiting the deposit (declined or expired) does not change its state and returns a deposit refund owed.
- [ ] AC-026 `[auto]`: Rescheduling a confirmed booking sets a new agreed time in the future and records the change with its date and reason; reason `client` is allowed once and only at least 48 hours before the current agreed time; `weather` and `studio` are always allowed and do not count; a rescheduled holiday booking frees its old slot and books the new one.

---

### US-007: Gallery window, restoring and storage

**As the** photographer
**I want** the close, reopen and delete dates computed from the publishing date
**So that** galleries close and photos are deleted on time, without manual work

**Requirements:** S8, D3, D5

#### Acceptance Criteria

- [ ] AC-027 `[auto]`: Publishing at a time sets `closesAt` to the end of the day (Chicago) 60 days after the publishing date and `deleteAfter` to the end of the day 365 days after it; the result is right across a daylight-saving change.
- [ ] AC-028 `[auto]`: A gallery is open when it is published, not closed or expired, and the current time is before `closesAt` (or before `reopenedUntil` after restoring); it is closed at exactly `closesAt`.
- [ ] AC-029 `[auto]`: Restoring is allowed only for a closed gallery before `deleteAfter`; the fee is the setting's restoring fee; after `restoringPaid`, `reopenedUntil` is the end of the day 14 days later, or `deleteAfter` if that is earlier.
- [ ] AC-030 `[auto]`: Given the current time and a list of galleries, `core` returns which to close (open past `closesAt` or `reopenedUntil`) and which to delete (past `deleteAfter`); a gallery is never in both lists, and an expired one is in neither.

---

### US-008: Delivery due dates

**As the** photographer
**I want** each session's delivery due date
**So that** I deliver within 7 days, or by the holiday delivery date

**Requirements:** S10

#### Acceptance Criteria

- [ ] AC-031 `[auto]`: The due date of an any-date session is the session's calendar date (Chicago) + the delivery days (7); for a holiday session it is the holiday date's delivery date; it is recomputed when the session is rescheduled.
- [ ] AC-032 `[auto]`: A session is overdue when the current time is after the end of its due date and its gallery is not published; a published gallery is never overdue.

---

### US-009: Releases and who must sign

**As the** photographer
**I want** the release choices and the list of required signers checked by `core`
**So that** I only use photos as each person allowed, and I know whose signature is missing

**Requirements:** S6

#### Acceptance Criteria

- [ ] AC-033 `[auto]`: A release choice is exactly one of `private`, `pet_only`, `portfolio_only`, `full_promotion`; a missing choice is rejected (never defaulted). Partner sharing `yes` needs a partner name; `no` has none.
- [ ] AC-034 `[auto]`: The signers required for a booking are the client (role `client`, or `parent_or_guardian` when the client signs for a child named in the request) and each other adult named in the request (role `other_adult`); the client signs with the request, and each other adult has a signature request that is pending until signed.
- [ ] AC-035 `[auto]`: A booking's release status lists each required signer as signed or missing, and says whether the client's release (needed for approval) is present.
- [ ] AC-036 `[auto]`: A change of choice after signing is a new record with its date; earlier records stay unchanged; the choice in force for a use on a given date is that of the latest record made on or before that date.

---

### US-010: Reviews

**As the** photographer
**I want** review states and removal reasons fixed by the review policy
**So that** reviews are published unedited and removed only for an allowed reason

**Requirements:** S9

#### Acceptance Criteria

- [ ] AC-037 `[auto]`: Review changes: invited → submitted (client, once), submitted → published (photographer), submitted or published → removed (photographer); anything else, including any change to a submitted review's name, rating or text, is rejected.
- [ ] AC-038 `[auto]`: Removing a review needs one of the reasons `spam`, `abuse`, `threat`, `private_information`, `unrelated`; any other reason or none is rejected.
- [ ] AC-039 `[auto]`: A review for a booking with a referral discount is always marked as having received a discount, whatever the submitted form says.

---

### US-011: Validation of every request shape

**As a** developer
**I want** one schema per request shape in `core`
**So that** the form in the browser and the route on the server accept and reject exactly the same input

**Requirements:** S11, D1, D6

#### Acceptance Criteria

- [ ] AC-040 `[auto]`: The booking request is accepted with: a service id; the client's name, email and phone; a location; one or more pets (name, breed, age); optional concerns and notes; preferred times (1 to 3, in the future) or a holiday slot, as the service needs; the session rules accepted; the release (AC-033) and signature (AC-041); optional children's first names; other adults (name and email each); an optional referral code; the language (`en` or `es`); and the confirmation of being 18 or older. Each missing, malformed or too long field is rejected with its path and an error code (table-driven).
- [ ] AC-041 `[auto]`: A signature (the client's or another adult's) needs a typed full name of 2 to 100 characters after trimming, the consent box ticked, the text version signed and, for the client, the session rules accepted.
- [ ] AC-042 `[auto]`: An approval needs an agreed time in the future for an any-date booking and none for a holiday booking; a decline accepts an optional note.
- [ ] AC-043 `[auto]`: A photo selection needs unique photo ids that all belong to the gallery, and at least the service's photo count, or every photo when the gallery has fewer.
- [ ] AC-044 `[auto]`: A review submission needs a rating from 1 to 5 (whole), text of 1 to 2000 characters after trimming, a shown name of 1 to 60 characters, the two disclosure answers (discount or gift; connection to the business) and the confirmation of being 18 or older.
- [ ] AC-045 `[auto]`: No validation or rule error contains the submitted value (names, emails, addresses, pet details, signatures and codes never appear in an error), only the field path and the code.

---

### US-012: Service area as data

**As a** visitor (through the site)
**I want** the studio's service area stated the same way everywhere
**So that** I know before requesting whether the studio comes to me

**Requirements:** S12

#### Acceptance Criteria

- [ ] AC-046 `[auto]`: `core` exports the service area: base Buffalo Grove, IL; radius 30 miles; no travel fee inside it; a statement in English and Spanish; no street address.
- [ ] AC-047 `[device]`: `architecture.md` records Zod in §5 and the decisions of this feature (deposit wait, restoring through Stripe with its payment kind, the reopen days, photographer rescheduling, rounding, time zone) in §3 and §6, and `idea.md` decision 15 says restoring is paid online.

---

## Requirement Coverage

| Requirement | Covered by |
|---|---|
| S1 Entities and the state machine of §3 | AC-001, AC-002, AC-020, AC-021 |
| S2 Service and price rules | AC-003, AC-004, AC-005, AC-006, AC-007 |
| S3 Order totals in cents | AC-008, AC-009, AC-010, AC-011, AC-012 |
| S4 Referral shares owed | AC-013, AC-014, AC-015, AC-016 |
| S5 Holiday slots | AC-017, AC-018, AC-019 |
| S6 Release choices and who must sign | AC-033, AC-034, AC-035, AC-036 |
| S7 Allowed transitions and who may make them | AC-020, AC-021, AC-022, AC-023, AC-024, AC-025 |
| S8 Gallery window, restoring, storage period | AC-027, AC-028, AC-029, AC-030 |
| S9 Review states and removal reasons | AC-037, AC-038, AC-039 |
| S10 Delivery due dates | AC-031, AC-032 |
| S11 Input validation for every request shape | AC-040, AC-041, AC-042, AC-043, AC-044, AC-045 |
| S12 Service-area statement as data | AC-046 |
| D1 Zod | AC-040, AC-047 |
| D2 Deposit wait 48 hours | AC-003, AC-022, AC-023 |
| D3 Restoring through Stripe, 14 days | AC-002, AC-020, AC-029, AC-047 |
| D4 Photographer rescheduling | AC-026, AC-031 |
| D5 Rounding and time zone | AC-009, AC-015, AC-027, AC-031 |
| D6 Pure functions, error codes without values | AC-021, AC-045 |
