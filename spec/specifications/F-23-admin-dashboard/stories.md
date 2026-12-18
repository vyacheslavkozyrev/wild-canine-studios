# User Stories — Admin dashboard (F-23)

Feature entry: `spec/documents/features.md` → F-23
Requirements owned by this feature: the F-23 scope items (see Requirement Coverage); idea decision 28 (the admin area shows each session's due date). Reads what F-14 to F-22 keep; `reviewsWaitingCount` (F-22) is the count of reviews waiting. Replaces the section cards of the F-08 dashboard at `/admin`.

## Decisions (Specify, 2026-12-18)

- **D1 One read, no new data:** the dashboard is read-only. It adds no stored field and no write; one read function in `server` collects the figures from the existing repositories and `core` derives them (states, due dates, closing windows, sums). The page calls the read function directly (architecture decision 30).
- **D2 Payments (owner, 2026-12-18):** received and refunded totals, in integer cents, per payment kind (deposit, balance, restoring, refund) for two periods: the current calendar month (America/Chicago) and the last 30 days; plus a net total for each period (received minus refunded). Sums are computed in `core` from the stored payment amounts, never from the live settings. A restoring payment flagged `needsRefund` is listed separately with its count.
- **D3 Section links (owner, 2026-12-18):** the F-08 section cards become a compact row of links below the status panels; the left navigation is unchanged.
- **D4 Counts link to the work:** each panel shows a count and links to the admin page where the work is done (Requests, Sessions, Referrals, Reviews). A list of at most 10 items is shown inside a panel, soonest or oldest first; beyond that the panel says how many more there are and links to the full page.
- **D5 Due dates:** delivery due date is the booking's stored `deliveryDueDate` (7 days after the session, or the holiday delivery date); a booking is *overdue* when the date has passed and it is not delivered, *due soon* when it falls within the next 3 days (Chicago calendar days).
- **D6 Windows:** "upcoming sessions" are confirmed bookings with an agreed time in the next 14 days; "closing or deleting" covers galleries whose effective close time, or whose delete-after date, falls in the next 30 days (F-21 dates).
- **D7 Privacy:** the dashboard shows client names and pet names as the Requests and Sessions pages already do, never emails, addresses, signatures, release choices or any token; no log line holds a name or a figure that identifies a client, only counts and codes (CLAUDE.md privacy rule).
- **D8 Failure:** a panel whose read fails shows an error notice with a retry link and the other panels still show; the page never shows a partial figure as if it were complete.

## Out of Scope

- Charts, trends, exports, date-range pickers and revenue forecasts; the periods of D2 are fixed.
- Any action on the dashboard itself (approve, publish, refund, record a payout): each panel links to the page that does it.
- Notifications, emails or push messages about the figures.
- Tax, accounting or Stripe payout (bank transfer) reconciliation; money comes from the stored payments only.
- A Spanish dashboard: the admin area is English only (architecture decision 31).
- New states, fields or settings in `core`; the thresholds of D5 and D6 are constants of this feature.
- Per-referrer detail (F-13 page) and per-review moderation (F-22 page).

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-23 AC-003`).

### US-001: See the state of every booking at a glance

**As the** photographer
**I want to** open the dashboard and see how many bookings are in each state, and the requests waiting for me
**So that** I know at once what needs my decision

**Requirements:** F-23 bookings by state

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: The dashboard shows one count per booking state of the state machine (requested, awaiting deposit, confirmed, in editing, gallery open, delivered, closed, expired, declined, cancelled by client, cancelled by studio), derived in `core` from the stored bookings; the counts add up to the number of bookings.
- [ ] AC-002 `[auto]`: With no bookings every count is 0 and the panel shows an empty message, not an error.
- [ ] AC-003 `[auto]`: Each count links to the Requests or Sessions page filtered the way that page already supports; a state with no such filter links to the unfiltered list.
- [ ] AC-004 `[auto]`: The `requested` count and the 10 oldest requests (client name, service, requested date) are shown first, with a link to the Requests page; more than 10 shows "and N more".

---

### US-002: See upcoming sessions and missing signatures

**As the** photographer
**I want to** see the sessions coming up and which ones still lack a signature
**So that** I can chase signatures before I shoot

**Requirements:** F-23 upcoming sessions, missing signatures

#### Acceptance Criteria

- [ ] AC-005 `[auto]`: Upcoming sessions list confirmed bookings whose agreed time is within the next 14 days (Chicago), soonest first, with client name, pets, service, date and time; a booking in the past or not confirmed is not listed.
- [ ] AC-006 `[auto]`: A session whose required release is complete shows no warning; one with a missing required signature (the client's, a guardian's or another adult's, by the F-15 rules in `core`) shows "N signatures missing" and sorts into the missing-signatures list.
- [ ] AC-007 `[auto]`: The missing-signatures panel lists every approved, not yet shot booking (awaiting deposit or confirmed) with at least one missing signature, soonest session first, each linking to its booking page; the panel never shows the signer's email, the signature or the release choice.
- [ ] AC-008 `[auto]`: A booking whose signatures are all present, a declined or cancelled booking and a booking already shot are never listed as missing.
- [ ] AC-009 `[auto]`: Both panels show an empty message when there is nothing to list.

---

### US-003: See which galleries are due, waiting or overdue

**As the** photographer
**I want to** see which photos I owe, and which galleries wait for the client
**So that** I deliver on time and know who has not chosen or paid

**Requirements:** F-23 galleries due for delivery (7-day and holiday due dates), galleries waiting for selection or payment

#### Acceptance Criteria

- [ ] AC-010 `[auto]`: The "photos to deliver" panel lists confirmed and in-editing bookings (no published gallery yet) by their stored delivery due date, earliest first, each marked *overdue* (due date before today, Chicago) or *due soon* (within the next 3 days) or neither.
- [ ] AC-011 `[auto]`: A holiday mini booking shows its holiday delivery date as the due date, and any other booking shows the date 7 days after its session, as stored on the booking; the dashboard never recomputes a due date differently from the booking page.
- [ ] AC-012 `[auto]`: The due date boundary is a Chicago calendar day: a booking due today is *due soon*, not *overdue*, until the day ends, across a daylight-saving change.
- [ ] AC-013 `[auto]`: The "waiting for the client" panel lists bookings with a published, open gallery that are not delivered, split into *selecting* (order still `selecting`, or no order yet) and *awaiting payment* (order `awaiting_payment`), with days since the gallery was published, oldest first.
- [ ] AC-014 `[auto]`: A delivered booking, a closed gallery and a booking without a published gallery never appear in the waiting panel.
- [ ] AC-015 `[auto]`: Each listed booking links to its Photos page (`/admin/bookings/<id>/photos`); lists longer than 10 show the 10 first and "and N more".

---

### US-004: See the money received and refunded

**As the** photographer
**I want to** see the payments received and the refunds for this month and the last 30 days
**So that** I know what the studio has taken without opening Stripe

**Requirements:** F-23 payments received and refunds; D2

#### Acceptance Criteria

- [ ] AC-016 `[auto]`: The payments panel shows, for the current Chicago calendar month and for the last 30 days, the received total per kind (deposit, balance, restoring), the refunded total, and the net (received minus refunded), as integer cents summed in `core` and formatted as dollars for display.
- [ ] AC-017 `[auto]`: Only payments whose recorded status is succeeded count; pending, failed, expired and voided payments are not summed.
- [ ] AC-018 `[auto]`: A payment is placed in the period by its recorded time in Chicago time: a payment at 23:30 on the last day of a month counts in that month, and the first minute of the next month does not.
- [ ] AC-019 `[auto]`: Amounts are the amounts recorded with each payment; changing a pricing setting changes no figure on the dashboard.
- [ ] AC-020 `[auto]`: A restoring payment flagged `needsRefund` is not hidden: the panel shows "N payments need a refund" with a link to the booking, and it still counts as received money.
- [ ] AC-021 `[auto]`: With no payments every figure is $0.00.

---

### US-005: See referral shares owed and reviews waiting

**As the** photographer
**I want to** see what I owe referrers and which reviews wait for a decision
**So that** I pay and moderate on time

**Requirements:** F-23 referral shares owed, reviews waiting

#### Acceptance Criteria

- [ ] AC-022 `[auto]`: The referral panel shows the total owed (all shares earned minus all payouts recorded, in cents, from `core`) and the referrers with a positive balance, largest first, each linking to the referrer's page; at most 10 are shown, with "and N more".
- [ ] AC-023 `[auto]`: A referrer whose payouts cover the shares (balance 0) is not listed; a total of 0 shows an empty message.
- [ ] AC-024 `[auto]`: The reviews panel shows the number of reviews waiting (status `submitted`) from `reviewsWaitingCount`, the same number as the Reviews navigation badge, and links to the Reviews page; 0 shows "No reviews waiting".
- [ ] AC-025 `[auto]`: Removed, published and invited-but-not-submitted reviews are not counted as waiting.

---

### US-006: See galleries closing and photos about to be deleted

**As the** photographer
**I want to** see which galleries close, and which photos are deleted, in the next 30 days
**So that** clients are warned and nothing is lost by surprise

**Requirements:** F-23 galleries closing or photos being deleted in the next 30 days

#### Acceptance Criteria

- [ ] AC-026 `[auto]`: The "closing soon" list shows open galleries whose effective close time (`reopenedUntil` else `closesAt`) falls within the next 30 days, earliest first, with the close date and whether the booking is delivered; a gallery already closed is not listed.
- [ ] AC-027 `[auto]`: The "photos being deleted" list shows galleries whose photos are still stored and whose delete-after date falls within the next 30 days, earliest first; a gallery whose photos are already deleted (`photosDeletedAt`) is not listed.
- [ ] AC-028 `[auto]`: A gallery whose close time is exactly 30 days away (end of that Chicago day) is listed; one 31 days away is not.
- [ ] AC-029 `[auto]`: Each row links to the booking's Photos page, and shows the status of the F-21 reminder (sent, failed, not yet due) without any email address or token.
- [ ] AC-030 `[auto]`: Both lists show an empty message when empty.

---

### US-007: A dashboard that is safe, fast and fits the admin frame

**As the** photographer
**I want to** open the dashboard on my phone or laptop and trust it
**So that** it is my daily start page

**Requirements:** F-23 one page; D1, D3, D7, D8

#### Acceptance Criteria

- [ ] AC-031 `[auto]`: `/admin` without an admin session redirects to sign-in as before (F-08); the read function refuses a non-admin caller and returns nothing.
- [ ] AC-032 `[auto]`: The dashboard page and its read function write nothing: no repository write method is called while rendering (tested with recording fakes).
- [ ] AC-033 `[auto]`: The read function reads each repository once per render (no per-booking query), so the number of database calls does not grow with the number of bookings.
- [ ] AC-034 `[auto]`: A failing read of one panel shows that panel's error notice with a retry link while the other panels still render; the error text holds a code only, never a name or an amount.
- [ ] AC-035 `[auto]`: No panel, link, log line or error holds a client email, address, signature, release choice, password, token or link token (tests assert on the rendered output and on the log calls).
- [ ] AC-036 `[auto]`: The section links of F-08 (Requests, Sessions, Holiday dates, Portfolio, Services, Referrals, Reviews, Content) stay on the dashboard as a compact row below the panels, each to the same address as before.
- [ ] AC-037 `[auto]`: All texts come from `admin.en.json`; every panel has a heading and every list a count readable by a screen reader; the greeting of F-08 stays.
- [ ] AC-038 `[auto]`: Each time boundary uses the clock passed in by the page (the tests fix it); `core` reads no clock.
- [ ] AC-039 `[device]`: On a phone (below 1024 px) the panels stack in one column with touch targets of at least 44 px, and on a laptop they sit in a grid without horizontal scrolling; the figures match the Requests, Sessions, Referrals, Reviews and Stripe test-mode dashboard for the same data.

---

## Requirement Coverage

| Requirement | Covered by |
|---|---|
| F-23 bookings by state | AC-001, AC-002, AC-003, AC-004 |
| F-23 upcoming sessions | AC-005, AC-009 |
| F-23 missing signatures | AC-006, AC-007, AC-008, AC-009 |
| F-23 galleries due for delivery (7-day and holiday due dates) | AC-010, AC-011, AC-012, AC-015 |
| F-23 galleries waiting for selection or payment | AC-013, AC-014, AC-015 |
| F-23 payments received and refunds | AC-016, AC-017, AC-018, AC-019, AC-020, AC-021 |
| F-23 referral shares owed | AC-022, AC-023 |
| F-23 reviews waiting | AC-024, AC-025 |
| F-23 galleries closing or photos being deleted in the next 30 days | AC-026, AC-027, AC-028, AC-029, AC-030 |
| F-23 one page (D1, D3, D7, D8) | AC-031, AC-032, AC-033, AC-034, AC-035, AC-036, AC-037, AC-038, AC-039 |
