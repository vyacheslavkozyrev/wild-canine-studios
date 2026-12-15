# User Stories — Photo selection and final payment (F-19)

Feature entry: `spec/documents/features.md` → F-19
Requirements owned by this feature: the F-19 scope items (see Requirement Coverage); idea decisions 2 (photos by service, extras $10), 3 and 12 (Stripe, USD), 37 (referral share); architecture decisions 5 (the webhook is the source of truth), 32 (terms on the booking), 35 (referral shares)

## Decisions (Specify, 2026-12-15)

- **D1 Selection rule:** to pay, the client must select **at least the service's included count** of photos; every photo above that count is an extra at the booking's `extraPhotoCents` (from the booking's terms, never the live catalog). A gallery with fewer photos than the included count lets the client select all of them and pay (the rule is `min(included, photos in the gallery)`).
- **D2 Saving:** each tick is stored on the server as the client makes it (they can leave and return, on any device that unlocks the gallery); pressing **Pay** freezes the selection into the order and starts Stripe Checkout. A selection can be changed until the order is paid.
- **D3 Open checkout:** changing the selection after a Checkout Session was started expires that session and voids the unpaid order amount; the next Pay builds a new order total and a new session. A webhook for a session that is not the current one never marks the order paid, unless that session was once the order's: a payment arriving for a session voided by a selection change is still applied for the amount frozen with that session (AC-026).
- **D4 Zero balance:** when the balance is $0 the client confirms without Stripe; the order becomes `paid` through the same state change as the webhook path (no card, no Stripe call), the share is recorded and delivery proceeds. Stripe is never called for a balance under the Stripe minimum.
- **D5 Totals:** `computeOrderTotals` in `core` (already holds the formula: service − referral discount − deposit credited + extras; discount on the service price only; deposit credited is the amount actually paid). The client page shows the lines; `server` sends Stripe the amount `core` computed.
- **D6 Share:** on the verified webhook for a booking with a referral code, one `ReferralShare` is written (append-only, idempotent on the Checkout Session id) with the amount `computeReferralShare` returns for the referrer's rate at that time; none for a booking without a code.
- **D7 On payment:** the verified webhook marks the order `paid`, the booking `delivered` (through the state machine), the selected photos `delivered`, and records the share. Queueing the zip and sending the delivery email belong to F-20; this feature leaves the state ready for them.
- **D8 Access:** selection and payment need the unlocked-gallery cookie of F-18 (same password, same rate limit) and an open gallery (`gallery_open`); a closed gallery, a not-yet-published one or a delivered one offers no selection change.
- **D9 Language:** the page, the Stripe Checkout page and the receipt email use the booking's language; a visitor can switch the page language with the site's switch.

## Out of Scope

- Full-size downloads, zips and the delivery email (F-20); this feature only marks photos delivered.
- Closing, restoring and deleting galleries (F-21).
- Moving to a bigger service after the session (idea decision 2).
- Discount codes and gift cards (F-27); tax; tips.
- Refunds of the balance, partial payments, and payment plans.
- Paying the referrer online (the photographer records payouts, F-13).
- Admin editing of a client's selection; the admin area only shows the order (the dashboard is F-23).
- A CAPTCHA or other new rate limits beyond F-18's.

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-19 AC-003`).

### US-001: Select photos

**As a** client
**I want to** pick the photos I want from my previews
**So that** I get exactly the photos I chose

**Requirements:** F-19 the client selects photos up to the service's count

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: In an open, unlocked gallery each ready photo has a select control with an accessible name from the page texts ("Select photo N of M"); the page shows "N selected, M included" and the number of extras.
- [ ] AC-002 `[auto]`: Ticking or unticking a photo stores the change on the server at once (a change function in `server`); the selection survives a reload and a different device that unlocks the same gallery.
- [ ] AC-003 `[auto]`: The selection holds only photos of this gallery in the state `ready`; a request naming a foreign, unknown or not-ready photo is refused and changes nothing.
- [ ] AC-004 `[auto]`: Two quick changes (two tabs, a double click) leave a consistent selection (last write per photo wins, no duplicate, no lost photo); a repeated tick of a selected photo changes nothing.
- [ ] AC-005 `[auto]`: A selection change is refused when the gallery is not `gallery_open`, is closed, the order is already `paid`, or the unlocked cookie is missing or invalid.
- [ ] AC-006 `[auto]`: Select and unselect need no payment and no price; a selection of any size up to the number of ready photos is accepted and stored.
- [ ] AC-007 `[auto]`: The selection counts are computed by `core` from the booking's terms (included count, extras), never from the live catalog or in the browser.

---

### US-002: See the extras and the total

**As a** client
**I want to** see the extra photo price and what I will pay
**So that** nothing surprises me at the payment

**Requirements:** F-19 sees the extra photo option with its price; sees the total

#### Acceptance Criteria

- [ ] AC-008 `[auto]`: The page shows the extra photo price from the booking's terms ("each photo above N costs $10") before the client selects more than the included count.
- [ ] AC-009 `[auto]`: The summary lists, from `core`'s totals: service price, referral discount (only when the booking has a referral code, with the percent), deposit paid (credited), extras (count × price) and the balance due; every line is in USD and in integer cents internally.
- [ ] AC-010 `[auto]`: The summary updates as the selection changes, and for a booking without a referral code the discount line is absent; extras are never discounted.
- [ ] AC-011 `[auto]`: The deposit credited is the amount the client actually paid (the booking's deposit payment), not the live setting.
- [ ] AC-012 `[auto]`: A selection below the included count shows how many more photos are needed (D1) and the Pay button is disabled with that reason in words; a gallery with fewer ready photos than the included count needs all of them (D1).
- [ ] AC-013 `[auto]`: Price figures use the studio's locale format for the page language (English `$1,234.56`, Spanish the site's format) and the page never computes a price in the browser.
- [ ] AC-014 `[auto]`: Totals use the terms of the booking; changing the service price or the pricing settings after the request changes nothing on this page.

---

### US-003: Pay the balance through Stripe

**As a** client
**I want to** pay the rest by card
**So that** my photos are delivered

**Requirements:** F-19 pays the balance through Stripe Checkout

#### Acceptance Criteria

- [ ] AC-015 `[auto]`: **Pay** freezes the selection into an order (service, selected count, extras count, totals) and starts a Stripe Checkout Session for exactly the balance `core` computed, in USD, with the booking id and the order id as metadata; it never sends a card number or personal data beyond the client's email.
- [ ] AC-016 `[auto]`: The client is sent to Stripe Checkout; the success and cancel URLs return to the gallery page of the same token (they begin with `SITE_URL`) and the page shows "payment received, finishing" or "payment cancelled" from the order state, not from the URL.
- [ ] AC-017 `[auto]`: Pay twice (a double click, two tabs) creates one order and one open session for the same selection; the second request returns the same checkout address.
- [ ] AC-018 `[auto]`: Pay is refused when the selection is below the included count (D1), the gallery is not open, the order is paid, the cookie is missing, or Stripe keys are not set (the page then says that payments are not set up); nothing is created.
- [ ] AC-019 `[auto]`: When Stripe refuses or is unreachable, the page says so in words with **Try again**, the order stays `awaiting_payment`, and no secret or Stripe error text reaches the page or a log.
- [ ] AC-020 `[auto]`: The Stripe Checkout Session expires after the Stripe minimum for the account (not longer than 24 hours) and the page offers a fresh Pay when it expires.
- [ ] AC-021 `[auto]`: The Stripe call goes through the `server` payment gateway used by F-16 (fake in tests); no test calls Stripe.

---

### US-004: Change the selection until payment

**As a** client
**I want to** change my mind before I pay
**So that** I pay only for the photos I want

**Requirements:** F-19 a selection can be changed until payment

#### Acceptance Criteria

- [ ] AC-022 `[auto]`: After the client started Pay and returned without paying, the selection is editable again and Pay builds a new order total from the new selection (D3).
- [ ] AC-023 `[auto]`: Changing the selection while a Checkout Session is open expires that session through the gateway and voids the unpaid order total; the old Checkout address no longer pays.
- [ ] AC-024 `[auto]`: A webhook `checkout.session.completed` for a session that is not the order's current session (an old or expired one) does not mark the order paid; it is recorded and the photographer is told through the booking history (the money is dealt with by hand).
- [ ] AC-025 `[auto]`: A selection change after the order is `paid` is refused; the page shows the selection as final, read-only.
- [ ] AC-026 `[auto]`: If a selection change races a payment (the webhook arrives after the change), the order is paid for the amount it was frozen with, and the page shows the frozen selection; the final state is consistent and never a selection that was not paid for.

---

### US-005: The payment is recorded on the verified webhook

**As the** photographer
**I want** an order to be paid only when Stripe says so
**So that** I never deliver photos for a payment that did not happen

**Requirements:** F-19 the verified webhook marks the order paid; architecture decision 5

#### Acceptance Criteria

- [ ] AC-027 `[auto]`: The existing Stripe webhook route verifies the signature on every call; a missing or invalid signature changes nothing and answers with an error; the order changes only on a verified `checkout.session.completed` for kind `balance`.
- [ ] AC-028 `[auto]`: A verified event marks the order `paid`, writes the `Payment` (kind `balance`, amount, Stripe ids, time), moves the booking `gallery_open` → `delivered` through the state machine with actor `payment`, and marks the order's selected photos `delivered`.
- [ ] AC-029 `[auto]`: The event is idempotent: the Stripe event id and the Checkout Session id are the keys; a replay or a second event writes no second payment, no second share, and changes no state.
- [ ] AC-030 `[auto]`: The amount in the event must equal the order's balance in cents and the currency `usd`; a mismatch changes nothing, is recorded for the photographer and answers with an error that makes Stripe retry only for transient failures.
- [ ] AC-031 `[auto]`: A payment for a booking that is no longer `gallery_open` (cancelled, closed) is not applied silently: it is recorded as needing attention in the booking's history without changing the booking state.
- [ ] AC-032 `[auto]`: Returning from Checkout does not change any state; before the webhook arrives the page shows "payment received, finishing" and reads the order state; once `paid` it shows the paid summary.
- [ ] AC-033 `[auto]`: The order, payment and history entries carry no card data, no password, no token and no email text; nothing of the sort is logged.
- [ ] AC-034 `[auto]`: The booking's history records the order paid, with the amount, but not the client's address.

---

### US-006: The referrer's share is recorded

**As the** photographer
**I want** a referrer's share recorded when the balance is paid
**So that** I know what I owe

**Requirements:** F-19 the referrer's share is recorded when the balance is paid; architecture decision 35, idea decision 37

#### Acceptance Criteria

- [ ] AC-035 `[auto]`: When the paid booking has a referral code, one `ReferralShare` is written: referrer, booking, amount from `core`'s `computeReferralShare` (the referrer's percent on the service price after the discount, rounded half up) and the time of payment; the F-13 pages show it as owed.
- [ ] AC-036 `[auto]`: A booking without a referral code, or whose referrer is unknown, records no share and does not fail the payment (the unknown referrer is noted in the history).
- [ ] AC-037 `[auto]`: A share is never written for a booking that is cancelled or never paid, and never twice for one booking (idempotent on the booking id).
- [ ] AC-038 `[auto]`: The share uses the referrer's rate in force when the balance is paid and the order's frozen service price after discount, never the live catalog.
- [ ] AC-039 `[auto]`: Because `ReferredBookingReader` was empty before F-19 for paid bookings, the reader now returns the booking with its paid time and the referral summary of F-13 shows it.

---

### US-007: A zero balance

**As a** client
**I want to** confirm my selection without paying when nothing is due
**So that** I still get my photos

**Requirements:** F-19 the total; the balance (D4)

#### Acceptance Criteria

- [ ] AC-040 `[auto]`: When `core` computes a balance of 0, the page shows **Confirm selection** in place of Pay, with the total line "Balance due: $0.00"; Stripe is not called.
- [ ] AC-041 `[auto]`: Confirming makes the order `paid` with a $0 balance through the same change function as the webhook path, moves the booking to `delivered`, marks the photos delivered and records the share (D6); a second confirm is idempotent.
- [ ] AC-042 `[auto]`: A balance below Stripe's minimum chargeable amount but above 0 is refused with a message to contact the studio, and nothing is created.

---

### US-008: Rules of the code

**As a** developer
**I want** the order logic split along the project layers
**So that** the same rules hold in every caller

**Requirements:** F-19 where `web`, `server`, `core`

#### Acceptance Criteria

- [ ] AC-043 `[auto]`: `core` holds the pure parts: the selection rule (D1), the totals (D5, extending `computeOrderTotals` where needed), the order state, the order-paid transition and the share amount; none reads the clock, randomness or the environment.
- [ ] AC-044 `[auto]`: `server` holds the order and selection repositories, the read and change functions (select, pay, confirm, apply payment) and the Stripe gateway call; `web` pages and route handlers only wrap them; no component calls a repository, the SDK or the site's own HTTP API; the lint boundary passes.
- [ ] AC-045 `[auto]`: The page texts of selection and payment are in `en.json` and `es.json` (same keys, "usted" in Spanish); the receipt wording is not invented in a component.
- [ ] AC-046 `[auto]`: The architecture notes (`architecture.md` §3, §6) record the order document, the selection storage, the open-session rule (D3) and the zero-balance path, and the setup notes in `CLAUDE.md` mention any new variable.
- [ ] AC-047 `[device]`: On a real phone (390 px wide) the selection grid, the counter, the summary and the Pay button are usable with one thumb; the touch targets are at least 44 px and the page does not jump while ticking.
- [ ] AC-048 `[device]`: With the local emulator, Azurite, `func start` and Stripe test mode with `stripe listen`: select the included count plus one extra, see the total, pay with the test card 4242, see the webhook mark the order paid, the booking `delivered`, the photos delivered and the share owed at Referrals; then repeat with a changed selection after an unpaid Checkout and confirm the old session cannot pay.

---

## Requirement Coverage

| Requirement | Covered by |
|---|---|
| The client selects photos up to the service's count | AC-001, AC-002, AC-003, AC-004, AC-005, AC-006, AC-007, AC-012 |
| Sees the extra photo option with its price | AC-008, AC-010, AC-013 |
| Sees the total (service − 10% referral discount − $20 deposit + extras) | AC-009, AC-010, AC-011, AC-012, AC-013, AC-014 |
| The referrer's share is recorded when the balance is paid | AC-035, AC-036, AC-037, AC-038, AC-039 |
| Pays the balance through Stripe Checkout | AC-015, AC-016, AC-017, AC-018, AC-019, AC-020, AC-021, AC-040, AC-041, AC-042 |
| The verified webhook marks the order paid | AC-027, AC-028, AC-029, AC-030, AC-031, AC-032, AC-033, AC-034 |
| A selection can be changed until payment | AC-022, AC-023, AC-024, AC-025, AC-026 |
| Where: `web`, `server`, `core` | AC-043, AC-044, AC-045, AC-046, AC-047, AC-048 |
