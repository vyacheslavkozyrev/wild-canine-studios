# User Stories — Booking approval and deposit (F-16)

Feature entry: `spec/documents/features.md` → F-16
Requirements owned by this feature: the F-16 scope items (see Requirement Coverage)

## Decisions (Specify, 2026-12-11)

- **D1 Pay link:** the approval email links to the site's own page `/pay/<token>` (the same token rules as the signing links of F-15: 32 random bytes in base64url, only the SHA-256 hash stored, never logged). Opening the page creates a fresh Stripe Checkout Session for the deposit, so the link works for the whole deposit wait (48 hours, architecture decision 15) although a Checkout Session itself lasts at most 24 hours. The page works in the booking's language.
- **D2 Expiry:** a timer job in `jobs` expires every `awaiting_deposit` booking past its deposit deadline (declined, held holiday slot freed, `booking-declined` email). The pay page refuses a booking past its deadline. A deposit that still arrives on a verified webhook for a booking that is no longer awaiting it (expired, declined, cancelled) is refunded in full (architecture decision 15).
- **D3 Cancellations:** both cancellations apply to a `confirmed` booking only. Cancelling by the client keeps the deposit; cancelling by the studio refunds it in full through Stripe. Each sends its existing email (`booking-cancelled-by-client`, `booking-cancelled-by-studio`) and frees a booked holiday slot. The photographer's cancel of a booking that has not paid yet is a decline (US-003).
- **D4 Agreed time:** on approval of a Gotcha Day or Standard booking the photographer sets a date and a time (America/Chicago), prefilled from the client's first preferred choice (its date and the start of its band) and freely editable, today or later. A holiday booking shows its held slot and the slot's time is the agreed time.
- **D5 Release gate:** approving needs the client's (or guardian's) signed release, as `core` already requires (architecture §3). Other adults' missing signatures do not block approval; they are shown as missing (the photographer checks before shooting).
- **D6 Payment truth:** a booking changes state because of a payment only on a verified Stripe webhook (`checkout.session.completed`), never on the browser's return from Checkout. The amount sent to Stripe is the deposit of the booking's terms, computed by `core`. A webhook event is processed once: a repeated or out-of-order event changes nothing the second time.
- **D7 Refunds:** the refund is requested from Stripe for the amount of the recorded deposit payment (never the current setting). The booking moves to `cancelled_by_studio` only when Stripe accepts the refund; if Stripe refuses or cannot be reached, the booking is unchanged and the photographer sees the error and can retry. The refund is recorded as a `Payment` of kind `refund` and finished on the verified refund webhook.

## Out of Scope

- Studio sessions, client self-cancellation and rescheduling from the client's own link (F-24, F-25); the photographer's rescheduling of a confirmed booking (the state machine allows it; its screen is not part of F-16).
- Balance payment, extras, referral share earning (F-19), restoring fee (F-21).
- Dashboard counts (F-23); reminders, SMS and calendar sync (F-28).
- Partial refunds, refunds of anything but the deposit, changing the deposit amount of an existing booking.
- Resending the approval email is limited to the pay link (US-002 AC-014); no general email history.
- Cancelling after photos are uploaded (`in_editing` and later states).

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-16 AC-003`).

### US-001: Work through the requests

**As the** photographer
**I want to** list the booking requests by state and open one
**So that** I can decide on each and see what is waiting for me

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: `/admin/bookings` can be filtered by state (requested, awaiting deposit, confirmed, declined, cancelled, all); the default shows requested and awaiting deposit first, each group newest first; the filter is a link, so a state can be bookmarked.
- [ ] AC-002 `[auto]`: each row shows the client, service, the first preferred date or the held holiday slot, the status, the release summary (F-15) and, for a booking awaiting the deposit, the deposit deadline; an overdue deadline is marked.
- [ ] AC-003 `[auto]`: `/admin/bookings/<id>` shows the whole request (contact, pets, concerns, location, notes, language, the preferred choices or the holiday slot, the terms with the deposit, the referral code and rate), the releases and the payments (deposit and refund, with status and time); an unknown id answers not found.
- [ ] AC-004 `[auto]`: the detail offers only the actions the state allows: approve and decline for requested; resend the pay link and decline for awaiting deposit; cancel by the client and cancel by the studio for confirmed; none for the other states; the other buttons are absent, not disabled, except approve (AC-006).
- [ ] AC-005 `[auto]`: the list and the detail are visible only to the signed-in admin, are written in English from `admin.en.json`, read fresh, and show no personal data in the page title or the log.

### US-002: Approve a request and send the deposit link

**As the** photographer
**I want to** approve a request with the agreed time
**So that** the client can pay the deposit and the session is held for them

#### Acceptance Criteria

- [ ] AC-006 `[auto]`: approve is disabled with its reason while the client's release is missing, and `core` refuses it too (error code, nothing stored); missing releases of other adults only show a warning (D5).
- [ ] AC-007 `[auto]`: for a Gotcha Day or Standard booking the approve form asks for a date and a time prefilled from the first preferred choice (D4); a missing time, a past time or a time that is not a valid America/Chicago time (including a daylight-saving gap) is refused with the field's error code.
- [ ] AC-008 `[auto]`: for a holiday booking the form shows the held slot and no time field; approving books nothing yet (the slot stays held until the deposit is paid).
- [ ] AC-009 `[auto]`: a successful approval moves the booking to `awaiting_deposit`, stores the agreed time, sets the deposit deadline to the approval time plus the deposit wait of the pricing settings in force, creates the pay token (hash only) and sends `booking-approved` in the booking's language with the date, the deposit amount from the booking's terms, the deadline and the pay link.
- [ ] AC-010 `[auto]`: approving a booking that is not `requested`, or a second approval submitted at once, is refused and changes nothing (no second token, no second email).
- [ ] AC-011 `[auto]`: when the email cannot be sent the approval is still stored, the photographer is told the email was not sent, and can resend it (AC-014); the request is never lost.
- [ ] AC-012 `[auto]`: opening `/pay/<token>` for a booking awaiting the deposit creates a Stripe Checkout Session for the deposit of the booking's terms (amount in cents from `core`, USD, the booking id in the session metadata, the client's email prefilled) and redirects to it; the success and cancel return pages are informational only and change no state (D6).
- [ ] AC-013 `[auto]`: an unknown or malformed token, a booking no longer awaiting the deposit, a booking past its deadline, and a booking already paid each show their own page in the booking's language (not found, expired, already paid) with the studio's contact, create no Checkout Session and reveal no booking details beyond the first name and the service.
- [ ] AC-014 `[auto]`: the photographer can resend the pay link for a booking awaiting the deposit before its deadline; it replaces the token (the old link stops working) and sends `booking-approved` again; it is refused after the deadline or in another state.

### US-003: Decline a request

**As the** photographer
**I want to** decline a request with an optional message
**So that** the client knows and the slot is free for someone else

#### Acceptance Criteria

- [ ] AC-015 `[auto]`: decline works on a `requested` or `awaiting_deposit` booking, takes an optional message of at most 1000 characters, moves the booking to `declined` and sends `booking-declined` in the booking's language, with the message when given.
- [ ] AC-016 `[auto]`: declining a booking with a held holiday slot frees the slot in the same change; declining one without a slot touches no holiday data.
- [ ] AC-017 `[auto]`: declining a booking in another state is refused and changes nothing; a decline of an `awaiting_deposit` booking invalidates its pay token.
- [ ] AC-018 `[auto]`: a failed email does not undo the decline; the photographer is told the email was not sent.

### US-004: The verified webhook confirms the booking

**As the** photographer
**I want to** have a booking confirmed only when Stripe confirms the deposit
**So that** the calendar never holds an unpaid session

#### Acceptance Criteria

- [ ] AC-019 `[auto]`: the webhook route verifies the Stripe signature on the raw body with the webhook secret from the environment; a missing, wrong or stale signature answers 400 and changes nothing; the secret and the body are never logged.
- [ ] AC-020 `[auto]`: a verified `checkout.session.completed` for a deposit of a booking awaiting it records a `Payment` of kind `deposit` (Stripe ids, amount in cents, status, time), moves the booking to `confirmed` and books a held holiday slot, in one change; the amount paid must equal the deposit of the booking's terms or nothing is confirmed and the mismatch is reported to the photographer.
- [ ] AC-021 `[auto]`: on confirmation `booking-confirmed` (date, time, location) goes to the client and `booking-confirmed-studio` to the studio, in the right languages; a failed send never undoes the confirmation.
- [ ] AC-022 `[auto]`: the same event delivered again, or after the booking moved on, changes nothing and answers 200 (idempotent on the Stripe event and session ids).
- [ ] AC-023 `[auto]`: a verified deposit payment for a booking that is expired, declined or cancelled is refunded in full (D2), recorded as a refund payment, and shown on the booking detail; nothing else changes.
- [ ] AC-024 `[auto]`: events of other types, and sessions of other payment kinds or without a booking, are acknowledged with 200 and ignored.
- [ ] AC-025 `[auto]`: the browser's return from Checkout, however it ends, never changes a booking; a client who returns before the webhook sees a page that says the payment is being confirmed.

### US-005: An unpaid deposit expires

**As the** photographer
**I want to** have unpaid approvals expire by themselves
**So that** held days and slots do not stay blocked

#### Acceptance Criteria

- [ ] AC-026 `[auto]`: the timer job finds every `awaiting_deposit` booking whose deadline has passed (time passed in, never the clock in `core`), moves it to `declined` through the state machine, frees a held holiday slot, invalidates the pay token and sends `booking-declined` to the client.
- [ ] AC-027 `[auto]`: a booking whose deposit arrived before the job runs is not expired; running the job twice, or two instances at once, expires each booking once and sends one email.
- [ ] AC-028 `[auto]`: one booking failing (database or email) does not stop the others; the next run retries it, and the job logs counts and booking ids only, no personal data.
- [ ] AC-029 `[auto]`: the job's schedule and its built entry are registered in `apps/jobs` and loaded by the built-entry test.

### US-006: Cancel a booking

**As the** photographer
**I want to** record a cancellation by the client or cancel the booking myself
**So that** the calendar and the client's money are right, and the client is told

#### Acceptance Criteria

- [ ] AC-030 `[auto]`: "cancelled by the client" works on a `confirmed` booking, moves it to `cancelled_by_client`, keeps the deposit (no refund call), frees a booked holiday slot and sends `booking-cancelled-by-client`.
- [ ] AC-031 `[auto]`: "cancelled by the studio" works on a `confirmed` booking: it asks Stripe for a full refund of the recorded deposit payment (D7), then moves the booking to `cancelled_by_studio`, frees a booked holiday slot and sends `booking-cancelled-by-studio`, which says the deposit is refunded.
- [ ] AC-032 `[auto]`: when Stripe refuses or cannot be reached, the booking and the slot are unchanged, no email is sent, the photographer sees the error and can retry, and a retry never refunds twice (the refund request carries an idempotency key from the payment id).
- [ ] AC-033 `[auto]`: the refund is stored as a `Payment` of kind `refund` (pending) and finished on the verified refund webhook (succeeded or failed); a failed refund is shown on the detail with a retry.
- [ ] AC-034 `[auto]`: both actions ask for a confirmation naming the consequence (deposit kept, or refunded) before they run, take an optional internal note of at most 500 characters stored on the booking, and are refused in any other state.
- [ ] AC-035 `[auto]`: the cancellation emails carry the client's name, the pet's name and the session date, are sent in the booking's language, and a failed send never undoes the cancellation.

### US-007: Safe, English-only admin and a client page on a phone

**As the** photographer and as a client
**I want to** use these pages on a phone and trust them with my data
**So that** nothing leaks and everything is reachable

#### Acceptance Criteria

- [ ] AC-036 `[auto]`: every change function of this feature (approve, decline, resend, cancel) is reachable only by the signed-in admin through route handlers that only wrap it; the pay page and the webhook are the only public entries and use no other data than their token or signature.
- [ ] AC-037 `[auto]`: money is integer cents from `core` end to end; the pay page, the emails and the admin show the deposit from the booking's terms, never from the live pricing settings; the Stripe key and the webhook secret are read from the environment only.
- [ ] AC-038 `[auto]`: the pay tokens, Stripe ids, client names, emails, locations and pet details never appear in a log line, an error message or a page title.
- [ ] AC-039 `[auto]`: without Stripe configured (no key) the pay page and the approve action say payments are not set up and change nothing, so the app runs locally; the webhook answers 503.
- [ ] AC-040 `[auto]`: the pay pages and states (expired, already paid, not found, confirming) have every text in `en.json` and `es.json` with the same keys, a heading and a visible focus, and touch targets of at least 44 px below 1024 px.
- [ ] AC-041 `[device]`: with a real Stripe test-mode account and a registered webhook, a deposit paid by the test card confirms the booking, and both emails arrive; a refund by the studio appears in the Stripe dashboard.
- [ ] AC-042 `[device]`: on a phone the admin list and detail, the approve and cancel confirmations and the client's pay and return pages are readable and usable.

---

## Requirement Coverage

| Requirement (scope item of F-16) | Covered by |
|---|---|
| Admin list and detail of requests (with the release status) | AC-001 to AC-005 |
| Approve with the agreed time | AC-006 to AC-011, D4, D5 |
| Decline with an optional message, a held holiday slot is freed | AC-015 to AC-018 |
| On approval a Stripe Checkout payment link for the $20 deposit by email | AC-009, AC-012 to AC-014, D1 |
| The verified webhook confirms the booking and emails both sides | AC-019 to AC-025, D6 |
| An unpaid deposit link expires | AC-013, AC-026 to AC-029, AC-023, D2 |
| Cancellation by the client (deposit kept) | AC-030, AC-034, AC-035 |
| Cancellation by the studio (deposit refunded through Stripe), each with an email | AC-031 to AC-035, D7 |
| Safety, money in cents, no personal data in logs, phone use | AC-036 to AC-042 |
