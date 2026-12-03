# User Stories — Brand identity and clickable prototype (F-02)

Feature entry: `spec/documents/features.md` → F-02
Requirements owned by this feature: the F-02 scope items listed in **Requirement Coverage**; idea decisions 6 (watermark), 9 (brand developed in this project), 22 (brand references), 26 (message), 35 (nothing invented).

Decisions from Specify (owner, 2026-12-02):

- The prototype uses the photographer's own photos (28 dog portraits in the repository's `photos/` folder, git-ignored). Web copies are placed in the prototype.
- One brand direction, refined after the photographer's feedback.
- Public pages and the client's path only; admin screens are designed with their own features.
- English only. The language switch is shown, and Spanish is marked as coming soon.

Revision 2 (2026-12-02), after the photographer's brainstorm: services and prices (Holiday mini, Gotcha Day, Standard), the holiday offer, portfolio filters instead of category tiles, the Reviews and policy pages, the booking form's new fields with the session rules, release and signature, the release page for another adult, the gallery password and its 60-day window, the closed-gallery page, the review form, "Book a session" as the main action, and labelled placeholders instead of invented content. Extra photos only, no upgrade after the session. Then the owner's answers: extra photo $10, restoring fee $20, rescheduling and weather rules, raw files not included, referral codes with 10% off, reviews by invitation only, and draft policy texts (`spec/documents/policies.md`) shown as drafts. Criteria are renumbered.

## Out of Scope

- Admin screens (F-07 onwards).
- Spanish pages (F-05).
- A real back end, real payments, real email or a real signature: the prototype uses sample data, and the payment step is a placeholder page.
- Application code under `source/` (F-05 and later build the site from the approved prototype).
- Print-ready logo files and a full brand book; the logo is delivered as SVG for the web.
- Final legal wording: the policy pages show the draft texts of `spec/documents/policies.md`, marked as drafts under legal review.
- Studio sessions, online print orders, gift cards (post MVP).

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — a script can prove it (run in the UX coverage check).
- `[device]` — a person judges it in a browser; confirmed by the owner and the photographer at the UX approval.

### US-001: Brand identity

**As a** studio owner
**I want to** see the Wild Canine Studios brand: logo, colours, type and watermark
**So that** the photographer can approve one look for the whole site

**Requirements:** F-02 logo, palette, type, watermark, UI reference; idea decisions 6, 9, 22, 26

#### Acceptance Criteria

- [ ] AC-001 `[device]`: The prototype has a Brand page showing the full logo (mark and the name "Wild Canine Studios") and the small mark alone, each on a light and on a dark background.
- [ ] AC-002 `[auto]`: The logo and the mark are SVG files in the prototype, and each is well-formed.
- [ ] AC-003 `[device]`: The Brand page shows the palette as swatches, each with its name, hex value and role (for example primary action, text, background, accent, error).
- [ ] AC-004 `[auto]`: Every text and background pair used in the prototype has a contrast ratio of at least 4.5:1 (3:1 for text of 24 px and larger), and the Brand page lists each pair with its ratio.
- [ ] AC-005 `[device]`: The Brand page shows the type scale (headings, body, small text, buttons) with the font names and sizes, and the same fonts are used on every page.
- [ ] AC-006 `[device]`: The Brand page shows the watermark (the mark and the studio name) on at least one light and one dark photo, and states its size, position and opacity. The photo stays easy to judge, and the watermark cannot be cropped off without losing a large part of the photo.
- [ ] AC-007 `[device]`: The Brand page shows the shared UI elements: primary and secondary buttons, a disabled button with its reason, text field, date field, select, checkbox, radio choice, a field with an error, notices (info, success, warning, error), a card, a photo tile, a selected photo tile, and a labelled placeholder.
- [ ] AC-008 `[device]`: The look is warm, friendly, clean and uncluttered, with large photos, simple navigation and one clear "Book a session" action on every page; the message "calm handling of dogs and fast delivery" appears on the home page (idea decisions 9, 22, 26).

### US-002: Public pages

**As a** visitor (a dog owner, a new adopter, or a family wanting holiday photos)
**I want to** see the studio's work, services and prices, reviews and rules, and how to book
**So that** I can decide to book a session

**Requirements:** F-02 prototype: public pages; idea decisions 17, 22, 25, 27, 28, 30–35

#### Acceptance Criteria

- [ ] AC-009 `[device]`: Every page has the same header (logo; navigation: Portfolio, Services, About, Reviews, FAQ, Contact; the "Book a session" button; the language switch) and the same footer (email info@wildcaninestudios.com, phone and Instagram as labelled placeholders, the service area, and links to every policy page).
- [ ] AC-010 `[device]`: The home page shows a headline, the best photos, the three services with their prices, the holiday offer (December 5–6 and 12–13, 2026, photos delivered by December 19, with a "Book a holiday mini" action), the service area, and the "Book a session" action.
- [ ] AC-011 `[device]`: The portfolio page shows the photos in one grid with filters All, Dogs, Pets with People, Holiday and Gotcha Day; choosing a filter shows only its photos and marks the filter as current; a filter with no real photos yet shows a labelled empty state, not invented photos; clicking a photo opens it larger, with next, previous and close.
- [ ] AC-012 `[device]`: The services page shows Holiday mini (20 minutes, 5 digital photos, $100, on the holiday dates), Gotcha Day (45 minutes, 10 digital photos, $175) and Standard (60 minutes, 15 digital photos, $200); the extra photo price ($10); the referral discount (10% off the service price with a referrer's code); prints as an add-on quoted on request; the $20 deposit and its refund rule (kept if the client cancels, refunded if the studio cancels); delivery times (within 7 days; holiday minis by the announced date); and how it works from request to download.
- [ ] AC-013 `[device]`: The about page introduces Timofey with a labelled placeholder for the owner's true story (no invented experience, awards or partners). The FAQ answers at least: where sessions happen (on location, Buffalo Grove and nearby suburbs), what to prepare, the safety rules, how long the gallery is open (60 days) and the advice to back up, how the deposit works, rescheduling (once, with 48 hours' notice) and weather, when photos are delivered, and that raw files are not included.
- [ ] AC-014 `[device]`: The contact page shows the email address, phone and Instagram (labelled placeholders), the service area, how to ask for a prints quote, and a "Book a session" action.
- [ ] AC-015 `[device]`: The language switch shows English as current and Spanish as "coming soon"; choosing Spanish does not leave the page.
- [ ] AC-016 `[device]`: The reviews page shows no sample or invented reviews: an empty state ("No reviews yet"), a short summary of the review policy, a link to it, and the note that reviews come only from clients invited after their session (no public review form). A sample review form (reached as an invited client would, from the download page) has: name as shown, a star rating (1–5) chosen by more than colour, review text, disclosure of any discount or gift, disclosure of a connection to the business, and confirmation of being 18 or older; sending it shows a thank-you state that says the review is published after a check for spam, without editing.
- [ ] AC-017 `[device]`: Policy pages show the draft texts of `spec/documents/policies.md` v0.1: booking policies, session rules and safety, liability, photo release, gallery and download rules, review policy, site terms and privacy. Each page shows its version and is visibly marked "Draft — under legal review"; the owner's bracketed items (phone, Instagram handle, proposed retention periods) are labelled placeholders.

### US-003: Booking request with the rules and release

**As a** visitor
**I want to** request a session for my pets, accept the rules and sign the release
**So that** the photographer can approve a time with me

**Requirements:** F-02 prototype: client path (booking request); idea decisions 1, 5, 11, 13, 20, 27, 29, 32

#### Acceptance Criteria

- [ ] AC-018 `[device]`: The request form asks for: service; preferred date and time (one to three for Gotcha Day and Standard; for the Holiday mini, one slot chosen from the sample holiday slots, with taken slots shown as unavailable and why); session location; client name, email and phone; one or more pets, each with name, breed and age (a second pet can be added and removed); behaviour or health concerns; referral code (optional: the sample code shows "10% off" when entered, an unknown code shows an error); notes (optional, including a prints quote). Required fields are marked.
- [ ] AC-019 `[device]`: The form states the service area next to the location field, that no home address is ever published, and that the photographer confirms the time before any payment.
- [ ] AC-020 `[device]`: The form's "Rules and release" section has: a required checkbox to accept the session rules (with a link to the booking policies and a short summary of the safety rules); the four release choices (Private, Pet only, Portfolio only, Full promotion), each with a one-line meaning, none preselected; a separate optional checkbox to share with a named partner or shelter, which shows a partner name field when ticked; a choice "a child is in the photos" that asks the signer to confirm being the parent or guardian; a place to add other adults in the photos (name and email) who will get their own signing link; a required confirmation of being 18 or older; and the signature: the full name typed, with today's date shown and the words "Typing your name is your signature".
- [ ] AC-021 `[device]`: Sending the form with a required field empty, an invalid email, an unknown referral code, no release choice, the rules not accepted or no signature shows an error next to each wrong field and a summary at the top; nothing is sent.
- [ ] AC-022 `[device]`: Sending a complete form shows a "Request sent" page that explains the next steps: a dated copy of the signed form is emailed, each other adult gets a signing link, the photographer replies, then a $20 deposit link confirms the booking.
- [ ] AC-023 `[device]`: A sample "Sign your photo release" page (what another adult reaches from their link) shows the booking it belongs to (date, service, client's first name; no address), the session rules, the four release choices (none preselected), the partner checkbox, the 18-or-older confirmation and the typed signature; signing shows a confirmation that a dated copy has been emailed.
- [ ] AC-024 `[device]`: A sample "Booking approved" page (what the client reaches from the approval email) shows the agreed date, time, location and service, the release choice signed, and a "Pay $20 deposit" action leading to the payment placeholder, then to a "Booking confirmed" page.

### US-004: Client gallery, selection and payment

**As a** client after my session
**I want to** see my photos, choose the ones for my service and pay the rest
**So that** I can download my photos

**Requirements:** F-02 prototype: client path (gallery, watermarked previews, selection, payment); idea decisions 2, 4, 6, 14, 17, 30

#### Acceptance Criteria

- [ ] AC-025 `[device]`: The gallery opens with a password page: the client types the password from the email. A wrong password shows an error and lets the client try again; the sample password opens the gallery.
- [ ] AC-026 `[device]`: The gallery shows every photo of the sample session as a watermarked preview, with the service name, how many photos it includes, how many are chosen, the date the gallery closes (60 days after it opened), and the advice to back up the photos after download.
- [ ] AC-027 `[device]`: The client selects and unselects photos; the count updates; a selected photo is clearly marked by more than colour; a photo can be opened larger with the watermark, and chosen from there.
- [ ] AC-028 `[device]`: When the service's count is reached, choosing one more offers adding it as an extra photo ($10) or not choosing it; there is no upgrade to another service.
- [ ] AC-029 `[device]`: A summary shows the service price, the referral discount when the booking has a code, the $20 deposit already paid, the extras, and the balance; the numbers match the rules (for example Standard with 2 extras: $200 − $20 + $20 = $200; the same with a referral code: $200 − $20 − $20 + $20 = $180). The sample gallery can be shown with and without a code.
- [ ] AC-030 `[device]`: "Pay and download" leads to the payment placeholder, then to the download page.

### US-005: Download, closed gallery and review

**As a** client who has paid
**I want to** download my photos at full size without the watermark, and know the rules for using them
**So that** I can keep and share them, and tell others about the session

**Requirements:** F-02 prototype: client path (download, closing, review); idea decisions 14, 15, 30, 31

#### Acceptance Criteria

- [ ] AC-031 `[device]`: The download page lists the paid photos without the watermark, each with a download action, and a "Download all (zip)" action; it states the date the gallery closes, asks the client to back up the photos, summarises the gallery rules (personal printing and sharing allowed; business or advertising use needs a written license; no added filters or watermark removal) with a link to them, and invites the client to leave a review.
- [ ] AC-032 `[device]`: A sample "Gallery closed" page says the gallery was open for 60 days, that restoring can be requested by email for $20 and is not guaranteed (photos are deleted one year after the gallery opened), and gives the email address.

### US-006: The prototype itself

**As a** studio owner
**I want to** open the prototype on a laptop or a phone and click through it
**So that** I can show it to the photographer for approval

**Requirements:** F-02 deliverable, desktop and phone, sample content and no back end; idea decision 35

#### Acceptance Criteria

- [ ] AC-033 `[auto]`: The prototype is static HTML, CSS and JavaScript in `spec/design/features/F-02-brand-identity/prototype/`, opens from `prototype/index.html` with no build step and no server, and every internal link, image, stylesheet and script it references exists.
- [ ] AC-034 `[device]`: Every page works at desktop width (1280 px) and phone width (390 px): nothing overflows sideways, the navigation becomes a menu button on the phone, the photo grids reflow, and the forms are usable with the keyboard alone.
- [ ] AC-035 `[device]`: A small, fixed note on every page says it is a prototype with sample data, and links to a start page listing every page and state of the prototype.
- [ ] AC-036 `[auto]`: The prototype contains only web copies of the photographer's photos (no file larger than 600 KB), and the original `photos/` folder is ignored by git.
- [ ] AC-037 `[device]`: Every action in the client's path leads somewhere: from the home page a person can reach the booking request, the release page for another adult, the approved booking, the gallery, the download page, the review form and back, by clicking only.
- [ ] AC-038 `[device]`: Nothing is invented (idea decision 35): no reviews, awards, years of experience, partners or photos of past work beyond the photographer's own photos; every missing piece of content (the about story, phone, Instagram, the owner's bracketed items in the policies) is shown as a visibly labelled placeholder, and every photo has a description for screen readers.

---

## Requirement Coverage

| Requirement (F-02 scope) | Covered by |
|---|---|
| Logo (full and small mark) | AC-001, AC-002 |
| Colour palette with contrast checked | AC-003, AC-004 |
| Type scale | AC-005 |
| Watermark (logo and name; size, place, opacity on light and dark photos) | AC-006 |
| UI reference (buttons, fields, cards, galleries, notices) | AC-007 |
| Brand tone and message (idea decisions 9, 22, 26) | AC-008 |
| Prototype: public pages (home with the holiday offer, portfolio with filters, services, about, FAQ, contact) | AC-009 – AC-015 |
| Prototype: reviews page and review form | AC-016 |
| Prototype: policy pages | AC-017 |
| Prototype: booking request with the rules, release and signature | AC-018 – AC-022 |
| Prototype: release for another adult | AC-023 |
| Prototype: approved booking and deposit | AC-024 |
| Prototype: gallery with watermarked previews, selection, payment | AC-025 – AC-030 |
| Prototype: download and closed gallery | AC-031, AC-032 |
| Desktop and phone | AC-034 |
| Sample content, no real back end | AC-024, AC-030, AC-035 |
| Static, no build step, in `prototype/` | AC-033, AC-036 |
| Clickable for the photographer's approval | AC-035, AC-037 |
| Nothing invented, labelled placeholders | AC-038 |
