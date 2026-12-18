# User Stories — Reviews (F-22)

Feature entry: `spec/documents/features.md` → F-22
Requirements owned by this feature: the F-22 scope items (see Requirement Coverage); idea decisions 7 and 31 (reviews), 35 (nothing invented); architecture decisions 7 (token pattern) and 12 (reviews only by invitation); the review policy text (`policies/reviews.md`). Builds on `core/review.ts` (F-04: states, removal reasons, referral disclosure) and the email catalog messages `review-invitation` and `review-submitted` (F-09).

## Decisions (Specify, 2026-12-17)

- **D1 Invitation timing (owner, 2026-12-17):** the invitation email is sent right after delivery, from the same paid path as the delivery email (F-20), once per booking, in the booking's language, text in the database (Content → Emails). A failed send is recorded and never undoes the payment or the delivery; the admin can resend.
- **D2 Link validity (owner, 2026-12-17):** the review link works only while the gallery is open (effective close time `reopenedUntil` else `closesAt`); after that it shows a notice and no form. A restored gallery makes the link work again until the new close time. One review per booking.
- **D3 Token:** a random token stored hashed (architecture decision 7); the raw token appears only in the emailed link. A resend creates a new token and the old link stops working. A review that is already submitted is never replaced.
- **D4 Moderation:** every review is stored `submitted`; the photographer publishes it unchanged, or removes it (while submitted or published) with one reason of the review policy (spam, abuse, threat, private information, unrelated). Nothing is edited. A removed review stays in the admin list with its reason and cannot be published again.
- **D5 Public display (owner, 2026-12-17):** name as typed, 1–5 stars, text, date, the disclosures; an average rating and the count above the list only when at least one review is published. The review is shown in the language it was written in (the form's language), with a small language label, on both language versions of the page. No pet photo, no service name, no session date.
- **D6 Form:** name as shown (1–60 characters), rating 1–5 (required, no default), text (10–2000 characters), two disclosure checkboxes (a discount or gift received; a connection to the business), and a required confirmation of being 18 or older. A booking with a referral always carries the discount disclosure, whatever the form says (`core`, F-04). The form is in the booking's language, with the language switch of the site frame.
- **D7 Spam protection (free, no third party):** a hidden honeypot field, a minimum time between opening and sending the form (signed timestamp in the form), and a limit on submits per link and per client address held in memory (same pattern as architecture decision 45). A refused spam submit shows the same thanks page and stores nothing.
- **D8 Notification:** a submitted review sends the `review-submitted` email to the studio, with a link to the admin Reviews page; a failed send never undoes the submit.
- **D9 Admin:** the admin's Reviews section replaces its "not available yet" page: submitted reviews first, then published, then removed; a count of reviews waiting is shown for F-23 to read.
- **D10 Privacy:** no log line, message or error holds a name, email, review text, token or address; logs hold ids and counts only. Public pages and the admin list never show the client's email or booking details.

## Out of Scope

- The dashboard tile of reviews waiting (F-23 reads the count this feature keeps).
- Editing a review, replying to a review, a public response by the studio, and "helpful" votes.
- Reminder emails for a client who has not reviewed, and invitations by anything other than email.
- Photos in a review, star-rating structured data (`aggregateRating`), and importing reviews from other sites.
- Reviews from anyone without an invitation, and reviews of a booking that was never delivered.
- Automatic moderation, automatic publishing and any third-party spam service.
- Translating a review into the other language.
- Changing the review policy text (F-06/F-07 own it); this feature only links to it.

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-22 AC-003`).

### US-001: The client is invited after delivery

**As a** client
**I want to** get a link to review my session as soon as my photos are delivered
**So that** I can tell others about my experience

**Requirements:** F-22 invitation after delivery; D1, D3

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: When an order's delivery email is sent (the paid path of F-20, including the zero-balance confirmation), a review for the booking is created `invited` with a random token stored only as a hash, and the `review-invitation` email is sent with a link to the review page in the booking's language.
- [ ] AC-002 `[auto]`: The invitation is created and sent once per booking: a repeated webhook event, a repeated confirmation or a retry creates no second review and sends no second email.
- [ ] AC-003 `[auto]`: A failed invitation send is recorded on the review with a reason code (never free text), does not undo the payment or the delivery, and the review stays `invited`.
- [ ] AC-004 `[auto]`: A booking that is not delivered (no paid order) has no review and no invitation; the invitation is never sent for a declined, cancelled or expired booking.
- [ ] AC-005 `[auto]`: The admin can resend the invitation for a booking whose review is still `invited`: a new token replaces the old one (the old link stops working) and the email is sent again; for a review already submitted, published or removed the action is refused with a reason.
- [ ] AC-006 `[auto]`: The invitation text is read from the database in the booking's language (English when unknown); a missing required placeholder is recorded as `text_missing` like the other emails, and blocks nothing else.
- [ ] AC-007 `[auto]`: The link holds only the raw token; no log line, queue message or error holds the token, the name or the address.

---

### US-002: The client writes a review

**As a** client
**I want to** write my review from the link in my email
**So that** my real experience is shown on the site

**Requirements:** F-22 review form, only invited clients can submit; D2, D3, D6, D7, D8

#### Acceptance Criteria

- [ ] AC-008 `[auto]`: A valid token on an `invited` review of an open gallery opens the form (no password, no sign-in) in the booking's language; the page names no client detail other than what the client types.
- [ ] AC-009 `[auto]`: An unknown, malformed or replaced (resent) token shows the same neutral "link not valid" page, with the same status and no hint of which case it is; no review is created by opening any link.
- [ ] AC-010 `[auto]`: When the gallery is closed (effective close time passed) the link shows a notice that reviews are no longer accepted for this link and no form; a restored gallery shows the form again (D2).
- [ ] AC-011 `[auto]`: A review that is already submitted, published or removed shows a "thank you, your review was received" page and no form; a second submit with the same token stores nothing and never replaces the first.
- [ ] AC-012 `[auto]`: The form validates in `core` on the server: name 1–60 characters after trimming, rating an integer 1 to 5, text 10–2000 characters after trimming, age confirmation required; each failure names the field and keeps what the client typed.
- [ ] AC-013 `[auto]`: A valid submit stores the submission unchanged (name, rating, text, the two disclosures, the language of the form, the time from the passed clock), sets the review `submitted`, and shows a thank-you page that says the review is published after the studio's check for the policy reasons only.
- [ ] AC-014 `[auto]`: The text is stored and later shown as plain text: Markdown, HTML and links are never rendered, and line breaks are kept.
- [ ] AC-015 `[auto]`: A booking with a referral always stores the "received a discount or gift" disclosure as true, even if the box was unchecked (F-04 AC-039); a booking without one stores what the client ticked.
- [ ] AC-016 `[auto]`: The form shows the disclosure checkboxes with plain labels, and the text that a discount or gift never depends on the rating, with a link to the review policy page.
- [ ] AC-017 `[auto]`: A filled honeypot field, a submit sooner than the minimum time after the form was opened, or a missing or altered timestamp stores nothing and shows the same thank-you page as a real submit.
- [ ] AC-018 `[auto]`: More than the allowed number of submits for one link or from one client address within the window is refused with a "try again later" message; the counters are in memory and the window ends by itself.
- [ ] AC-019 `[auto]`: A submitted review sends the `review-submitted` email to the studio (client name, rating, admin link); a failed send is recorded, shows no error to the client and does not undo the submit.
- [ ] AC-020 `[auto]`: The route handler only wraps a `server` change function; the page reads through a read function, never a repository (architecture decision 30); a `"use client"` file never imports `@wcs/server`.
- [ ] AC-021 `[device]`: On a phone, the form is usable: the star rating is easy to tap (44 × 44 px targets), the keyboard does not hide the submit button, and the thank-you page appears after sending.

---

### US-003: The photographer moderates reviews

**As a** photographer
**I want to** publish every review unchanged and remove one only for a reason of the review policy
**So that** the page is honest and each removal is recorded

**Requirements:** F-22 moderation by the policy, with the reason recorded; D4, D9

#### Acceptance Criteria

- [ ] AC-022 `[auto]`: The admin Reviews section (admin role only; a signed-out request is refused) lists the reviews: waiting for a check first (`submitted`, oldest first), then published, then removed; each row shows the name as shown, the stars, the text, the disclosures, the date and the state; the page does not show the client's email or the token.
- [ ] AC-023 `[auto]`: Publish moves a `submitted` review to `published` through the `core` state machine with the photographer as actor; the submission is unchanged, and the public reviews page and the home page are revalidated.
- [ ] AC-024 `[auto]`: Remove needs one reason from the policy list (spam, abuse, threat, private information, unrelated); it moves a `submitted` or `published` review to `removed`, records the reason and the time, and revalidates the public pages; a missing or other reason is refused.
- [ ] AC-025 `[auto]`: A removed review cannot be published again, and a published review cannot be set back to submitted; the admin shows no button for these and the change function refuses with a reason.
- [ ] AC-026 `[auto]`: There is no edit action or route: no function changes a stored submission's name, rating, text or disclosures.
- [ ] AC-027 `[auto]`: The admin shows each row's reasons for removal in plain words, and the admin labels come from `admin.en.json`; the Reviews entry of the admin navigation no longer shows the "not available yet" page.
- [ ] AC-028 `[auto]`: A function reads the count of reviews waiting (`submitted`), for the admin navigation badge and for F-23.
- [ ] AC-029 `[auto]`: Publish and remove ask for a confirmation in the UI before sending, and a double click or a repeated request after the change returns the current state without a second change or a second revalidation.
- [ ] AC-030 `[device]`: On a phone, the admin can read a long review, publish it and remove another with a reason, and each row's buttons are at least 44 px high.

---

### US-004: Visitors read the published reviews

**As a** visitor
**I want to** read real reviews with their disclosures
**So that** I can decide whether to book

**Requirements:** F-22 public reviews page with disclosures, empty state with no sample reviews, review policy page linked; D5, D10

#### Acceptance Criteria

- [ ] AC-031 `[auto]`: The reviews page (`/reviews` and `/es/reviews`) replaces the F-05 stub and lists only `published` reviews, newest first, each with the name as shown, the stars, the plain text, the date and its language label; `submitted`, `invited` and `removed` reviews never appear, and a removed review disappears at once after the revalidation.
- [ ] AC-032 `[auto]`: A review whose disclosure says a discount or gift was received, or a connection to the business, shows that in plain words next to it (in the page's language); a review with neither shows no disclosure line.
- [ ] AC-033 `[auto]`: With no published review the page shows an empty state and the invitation text for clients, with no sample, placeholder or invented review and no average (idea decision 35).
- [ ] AC-034 `[auto]`: With at least one published review the page shows the average (one decimal) and the count above the list; the average is computed in `core` from the published reviews only.
- [ ] AC-035 `[auto]`: The page links to the review policy page (F-06) in the same language, and states that every review is published unedited and removed only for the policy's reasons.
- [ ] AC-036 `[auto]`: The page's texts come from the message files in both languages with the same keys (Spanish with "usted"); the title and description come from the page's metadata; stars have a text alternative ("4 out of 5").
- [ ] AC-037 `[auto]`: The page reads through a read function and is cached with a tag that publish and remove revalidate; a failed read keeps serving the cached page, and an uncached one answers with the site's error page (architecture decision 30 D5).
- [ ] AC-038 `[auto]`: The public page and its data never hold the client's email, the booking id, the token hash or any session detail.
- [ ] AC-039 `[device]`: On a phone and at desktop width the list is readable: long names and long text wrap, the stars and disclosure labels have enough contrast, and the page passes a screen-reader check of the list and the stars.

---

### US-005: The review state is kept consistent

**As a** developer
**I want to** one reviewed state machine and repository for reviews
**So that** the rules of the policy hold wherever a review is changed

**Requirements:** F-22 data layer (architecture decision 30); D3, D4, D10

#### Acceptance Criteria

- [ ] AC-040 `[auto]`: A review repository with an in-memory and a Cosmos implementation (in the `bookings` container, `type: "review"`) passes the same contract tests; only `server` read and change functions call it.
- [ ] AC-041 `[auto]`: Every state change goes through `changeReview` in `core` with the actor; an invalid change (submit twice, publish a removed review, remove without a reason, a client publishing) is refused with the existing error codes and stores nothing.
- [ ] AC-042 `[auto]`: Storing a submit is a conditional write on the review's version, so two simultaneous submits with the same token store exactly one review.
- [ ] AC-043 `[auto]`: The token is compared by its hash in constant time, and the raw token is never stored, logged or returned by a read function.
- [ ] AC-044 `[auto]`: No log line, error or queue message of the review code holds a name, email, review text, token or address.

---

## Requirement Coverage

| Requirement | Covered by |
|---|---|
| After delivery the client gets an invitation link to leave a review | AC-001, AC-002, AC-003, AC-004, AC-005, AC-006, AC-007 |
| Only invited clients can submit (idea decision 31) | AC-008, AC-009, AC-010, AC-011, AC-042, AC-043 |
| The review form: name as shown, rating and text | AC-012, AC-013, AC-014, AC-021 |
| Disclosure of any discount or gift and of a connection to the business | AC-015, AC-016 |
| Confirmation of being 18 or older | AC-012 |
| Spam protection | AC-017, AC-018 |
| The photographer publishes every review without editing | AC-022, AC-023, AC-026, AC-029, AC-030 |
| Removal only for a reason allowed by the review policy, with the reason recorded | AC-024, AC-025, AC-041 |
| The public reviews page shows published reviews with their disclosures | AC-031, AC-032, AC-034, AC-036, AC-037, AC-038, AC-039 |
| An empty state with no sample reviews | AC-033 |
| The review policy page (F-06) is linked | AC-016, AC-035 |
| The photographer is notified of new reviews (idea) | AC-019 |
| Three layers and privacy (architecture decision 30, rules) | AC-007, AC-020, AC-028, AC-040, AC-044 |
