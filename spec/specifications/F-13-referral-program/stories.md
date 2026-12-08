# User Stories — Referral program (F-13)

Feature entry: `spec/documents/features.md` → F-13
Requirements owned by this feature: the F-13 scope items listed in **Requirement Coverage**; the code check consumed by F-14's booking form.

Decisions from Specify (owner, 2026-12-08):

- **D1 — Ports now, data later.** There is no booking, order or share storage yet: requests come with F-14 and the balance payment with F-19. F-13 stores referrers and payouts, and adds a referral-share repository and a read of the bookings that came from a code behind small interfaces (in memory for tests and, until F-14 and F-19 write real data, empty in production). The pages show what those return and say "No referred bookings yet." when empty. Owed = shares − payouts works from day one. F-13 never writes a share; F-19 does, using `computeReferralShare` (F-04).
- **D2 — Discount rate.** Edited on the Referrals page, a whole percent from 0 to 50, applied to new requests only: a booking already requested keeps its own rate (decision 32). A rate that would leave any service's price after the discount below the deposit is refused, naming the first such service (F-11 D4). The Services form (F-11) keeps carrying the rate unchanged.
- **D3 — Add, edit, turn off; never delete.** A referrer has name, contact, code, share percent (a whole percent, 0 to 100, of the service price after the discount) and active. A booking keeps its referrer id and the discount rate; shares already earned keep their amount; a new share percent applies to shares earned afterwards. Turning a code off stops new discounts only; bookings already referred still earn their share. The code is unique and case-insensitive (`validateReferralCode`, F-04).
- **D4 — Payouts are append-only.** A payout (date, amount, optional note) is recorded once and cannot be edited or deleted; its amount is a positive whole number of cents no larger than what is owed (`validatePayoutAmount`, F-04). Amounts are typed in dollars (F-11 D3).
- **D5 — The code check is a read function.** F-13 builds a server read that answers whether a code is valid (with the current discount percent) or not, and never reveals the referrer; F-14's form calls it. F-13 adds no public route.
- **D6 — Admin follows F-11 and F-12.** One "Referrals" section (`/admin/referrals`, replacing its "not available yet" page): the list with the discount-rate form, a referrer page (`/admin/referrals/<id>`) and an add page (`/admin/referrals/new`). Forms behave as F-11's (labels, field errors, "Saving…", saved message, leave warning). The admin area is English only.

## Out of Scope

- Writing referral shares (F-19, on the paid balance) and storing bookings with their referral code (F-14).
- The code field, its "10% off" confirmation and the request itself in the booking form (F-14); F-13 provides the read function.
- Paying shares online: payouts are made outside the site and only recorded (idea decision 37).
- Deleting a referrer, and editing or deleting a payout (D3, D4).
- Other discount codes and gift cards (not in the MVP).
- A discount on extras: the discount applies to the service price only (idea decision 37).
- Emails or statements to referrers.
- Concurrency control between two editors: the last save wins.
- A Spanish admin interface (F-08 D3).

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-13 AC-003`).

### US-001: Referrers, shares and payouts are stored and validated

**As a** developer
**I want** referrers, shares and payouts saved and read through repositories, change functions and read functions
**So that** the admin and the booking form share one checked source

**Requirements:** F-13 referrers, shares owed, payouts, unique code; architecture decision 30; D1, D3, D4

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: `core` exports Zod schemas for a referrer input (name, contact, code, share percent, active), the stored referrer, a payout input (date `YYYY-MM-DD`, amount in cents, optional note) and the stored payout and share documents; they reject an empty name or contact, a code that fails `validateReferralCode`, a share percent that is not a whole number from 0 to 100, an amount that is not a positive whole number of cents, and an impossible date, each with the field's path and code and never the value.
- [ ] AC-002 `[auto]`: Referrer, referral-share and payout repositories (Cosmos DB in `server`, in memory for tests, the same contract tests) list, read by id and save referrers, list payouts and shares of a referrer, and append a payout; none of them updates or deletes a payout or a share. A document that fails its schema reads as `invalid_document`. `server` holds the only code that uses them, through read and change functions.
- [ ] AC-003 `[auto]`: `saveReferrer` creates a referrer with a new id or saves an edit, validating the code against all referrers (`referral_code_duplicate` on the code field, compared without regard to case or surrounding spaces) and storing it in upper case; a refused change writes nothing and revalidates nothing. A code saved on an edit keeps the referrer's own code valid (no clash with itself).
- [ ] AC-004 `[auto]`: `recordPayout` reads the referrer's shares and payouts, computes the owed amount with `computeAmountOwed` and refuses an amount above it (`payout_exceeds_owed`), zero or negative (`invalid_amount`), an impossible date or an unknown referrer (`not_found`); on success it appends the payout and changes nothing else. A payout for a deactivated referrer is accepted (what is owed is still owed).
- [ ] AC-005 `[auto]`: `saveDiscountRate` saves the pricing settings with the new `referralDiscountPercent` and every other setting as stored; it refuses a value that is not a whole number from 0 to 50 (`invalid_percent`) and one that would put any service's price after the discount below the deposit (`price_below_deposit`, with the first such service's id); a refused change writes nothing; a saved one revalidates the services and FAQ pages as F-11's pricing change does.
- [ ] AC-006 `[auto]`: The read function `checkReferralCode(code)` returns `{ valid: true, discountPercent }` for a code of an active referrer (without regard to case or surrounding spaces) and `{ valid: false }` for an unknown code and for a code of a turned-off referrer; it returns nothing about the referrer and never logs the code. An empty code is `{ valid: false }` (the form treats an empty field as no code). When the referrers cannot be read it answers `unavailable`.
- [ ] AC-007 `[auto]`: The admin routes — save a referrer, record a payout, save the discount rate — each only wraps its change function: without an admin session they answer 401 and change nothing (as the F-08 admin routes); a refused value answers 400 with each error's field path and code; `unavailable` answers 503; success answers 200 with the saved data. No route logs a request body (codes, contacts and amounts are not logged).

---

### US-002: Seeing the referrers and what each is owed

**As a** photographer
**I want to** see my referrers, the bookings that came from each code and what each is owed
**So that** I know whom to pay and how much

**Requirements:** F-13 referrers, bookings from their code, shares owed, payouts recorded; D1

#### Acceptance Criteria

- [ ] AC-008 `[auto]`: `/admin/referrals` replaces the F-08 "not available yet" page for Referrals. Above the list sits the discount-rate form (US-005); below it the list of referrers in name order, each row linking to `/admin/referrals/<id>` with name, code, share percent, "Active" or "Turned off" (text, not colour alone), earned, paid and owed in dollars. An "Add a referrer" link opens `/admin/referrals/new`. With no referrers it says "No referrers yet." and still offers the link. All labels come from `admin.en.json`.
- [ ] AC-009 `[auto]`: `/admin/referrals/<id>` shows the referrer's details and three lists: referred bookings (a read function returns each booking's request date, service name, status and the share earned or "Not earned yet", never the client's name, email or pets), shares earned (booking, amount, date) and payouts (date, amount, note), newest first, with earned, paid and owed totals computed by `computeAmountOwed`. With no data each list says "No referred bookings yet.", "No shares earned yet." and "No payouts yet." An unknown id answers 404.
- [ ] AC-010 `[auto]`: A referred booking that was cancelled, declined, expired or never paid shows "No share" (the rule of `computeReferralShare`, F-04) and adds nothing to earned; shares and payouts that cannot be summed (`invalid_amount`) show "Couldn't compute what is owed." in place of the totals, and no amount.
- [ ] AC-011 `[auto]`: When the referrers cannot be read (`unavailable`), the list and referrer pages show "Couldn't load the referrers. Please try again." in place of the data, and no partial data.

---

### US-003: Adding and editing a referrer

**As a** photographer
**I want to** add a referrer with their code and share, change them and turn the code off
**So that** the program follows who refers me

**Requirements:** F-13 adds referrers (name, contact, code, share as a percentage, active); a code is unique, case-insensitive and can be turned off; D3, D6

#### Acceptance Criteria

- [ ] AC-012 `[auto]`: `/admin/referrals/new` shows a form with labelled fields: name, contact, code (hint: "3 to 20 letters, digits or hyphens. Not case-sensitive."), share (hint: "Percent of the service price after the discount.") and an "Active" checkbox (ticked). Saving a valid referrer calls the admin route; the page opens `/admin/referrals/<id>` with "Referrer added." The code is shown in upper case.
- [ ] AC-013 `[auto]`: A value refused by `core` (an empty name or contact, a code of the wrong format, a code already used by another referrer, a share that is not a whole percent from 0 to 100) is shown next to its field as a message from the admin message file (one per error code), the field gets `aria-invalid="true"` and `aria-describedby` pointing at the message, focus moves to the first wrong field, typed values stay in the form, and nothing is saved. The duplicate message does not say whose code it is.
- [ ] AC-014 `[auto]`: `/admin/referrals/<id>` has the same form filled with the stored values; saving shows "Saved."; ticking off "Active" shows the note "A turned-off code gives no discount to new requests. Bookings already referred still earn their share." Changing the share percent shows "The new share applies to shares earned from now on." and shares already earned keep their amounts.
- [ ] AC-015 `[auto]`: When a save fails with `unavailable`, the form shows "Couldn't save. Please try again." above the save button, keeps the typed values and shows nothing as saved. While a save is in progress the save button is disabled and says "Saving…".
- [ ] AC-016 `[auto]`: Leaving a form with unsaved edits through "← Referrals", a navigation entry, "View site" or "Sign out" first asks "Leave without saving? Your changes will be lost." with "Leave" and "Stay"; with no unsaved edits nothing is asked; closing or reloading triggers the browser's own prompt (as F-11 AC-025). This applies to the referrer form, the payout form and the discount-rate form.

---

### US-004: Recording a payout

**As a** photographer
**I want to** record that I paid a referrer
**So that** what is owed stays right

**Requirements:** F-13 records a payout (date, amount; paid outside the site); D4

#### Acceptance Criteria

- [ ] AC-017 `[auto]`: The referrer page has a "Record a payout" form with a date (today's date in Chicago time by default), an amount in dollars (hint: "Up to what is owed: $X.XX.") and an optional note. A payout is recorded with "Payout recorded.", appears at the top of the payouts list and lowers the owed total at once. When nothing is owed the form is replaced by "Nothing is owed." and the route refuses a payout.
- [ ] AC-018 `[auto]`: An amount that is empty, not dollars with at most two decimals, zero, or above what is owed (message with the owed amount: "That is more than the $X.XX owed."), and an impossible date are shown next to their field as in AC-013, and nothing is saved. A payout has no edit or delete control, and the form says "A recorded payout can't be changed."
- [ ] AC-019 `[auto]`: Pressing "Record" sends the request once: the button is disabled and says "Saving…" until the answer, so a second press cannot record the payout twice; a failure with `unavailable` shows "Couldn't save. Please try again." and keeps the typed values.

---

### US-005: The discount rate

**As a** photographer
**I want to** set the discount that a valid code gives
**So that** I can change the offer without a developer

**Requirements:** F-13 sets the discount rate (10% at launch); the discount applies to the service price only; D2

#### Acceptance Criteria

- [ ] AC-020 `[auto]`: The "Discount rate" form on `/admin/referrals` shows the stored rate (10 at launch) in a labelled percent field with the note "Applies to new requests. Requests already made keep their rate. The discount is on the service price only, not on extras." Saving shows "Saved. New requests get the new rate."
- [ ] AC-021 `[auto]`: A value that is empty, not a whole number, below 0 or above 50 is shown next to the field as in AC-013 ("Enter a whole percent from 0 to 50."); a rate that would put a service's price after the discount below the deposit shows "At that rate, {service name}'s price after the discount would not cover the $20.00 deposit." naming the first such service; nothing is saved in either case.
- [ ] AC-022 `[auto]`: The Services form (F-11) still saves with the stored referral rate unchanged, and a rate saved here is the one `bookingTerms` copies onto a booking requested afterwards; a booking priced earlier keeps its rate (table test with two rates in `core`).

---

### US-006: Seeing it work

**As a** photographer
**I want** the program to work with the real site and a real code
**So that** I can trust it before F-14 opens requests

**Requirements:** F-13 admin; D5

#### Acceptance Criteria

- [ ] AC-023 `[device]`: With the emulator seeded and the web app running (`CLAUDE.md` Setup), signed in as the admin: add a referrer "Test Groomer" with code `groomer-10` and share 10, check the code shows as `GROOMER-10` and the owed total is $0.00; add a second referrer with code `GROOMER-10` in other case and check the duplicate error; change the discount rate to 15 and back to 10; try 60 and check the error; turn the first code off and on; reload each page and check the values stay. Record no payout (nothing is owed). The photographer confirms the Referrals section reads clearly. Delete the test data from the emulator afterwards.

---

## Requirement Coverage

| Requirement | Covered by |
|---|---|
| F-13 adds referrers (name, contact, code, share as a percentage, active) | AC-001, AC-002, AC-003, AC-012, AC-013, AC-014, AC-015, AC-016 |
| F-13 sees per referrer the bookings that came from their code | AC-009, AC-011 |
| F-13 shares owed (earned when a referred booking's balance is paid; none for cancelled or unpaid bookings) | AC-002, AC-004, AC-008, AC-009, AC-010 |
| F-13 payouts recorded | AC-002, AC-004, AC-009, AC-017 |
| F-13 records a payout (date, amount; paid outside the site) | AC-001, AC-004, AC-017, AC-018, AC-019 |
| F-13 sets the discount rate (10% at launch) | AC-005, AC-020, AC-021, AC-022 |
| F-13 a code is unique and case-insensitive | AC-001, AC-003, AC-013 |
| F-13 a code can be turned off; a turned-off code no longer gives the discount to new requests | AC-006, AC-014 |
| F-13 the discount applies to the service price only | AC-020, AC-022 |
| F-13 code check for the booking form (consumed by F-14) | AC-006 |
| F-13 changes through server change functions and thin admin routes (decision 30) | AC-002, AC-003, AC-004, AC-005, AC-007 |
| F-13 admin lists and forms | AC-008, AC-009, AC-012 to AC-019 |
| F-13 works on the real site | AC-023 |
