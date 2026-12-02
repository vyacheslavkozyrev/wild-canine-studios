# User Stories — Brand identity and clickable prototype (F-02)

Feature entry: `spec/documents/features.md` → F-02
Requirements owned by this feature: the F-02 scope items listed in **Requirement Coverage**; idea decisions 6 (watermark), 9 (brand developed in this project), 22 (brand references).

Decisions from Specify (owner, 2026-12-02):

- The prototype uses the photographer's own photos (28 dog portraits in the repository's `photos/` folder, git-ignored). Web copies are placed in the prototype.
- One brand direction, refined after the photographer's feedback.
- Public pages and the client's path only; admin screens are designed with their own features.
- English only. The language switch is shown, and Spanish is marked as coming soon.

## Out of Scope

- Admin screens (F-07 onwards).
- Spanish pages (F-05).
- A real back end, real payments or real email: the prototype uses sample data, and the payment step is a placeholder page.
- Application code under `source/` (F-05 and later build the site from the approved prototype).
- Print-ready logo files and a full brand book; the logo is delivered as SVG for the web.
- Studio sessions, mini sessions, prints, gift cards (post MVP).

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — a script can prove it (run in the UX coverage check).
- `[device]` — a person judges it in a browser; confirmed by the owner and the photographer at the UX approval.

### US-001: Brand identity

**As a** studio owner
**I want to** see the Wild Canine Studios brand: logo, colours, type and watermark
**So that** the photographer can approve one look for the whole site

**Requirements:** F-02 logo, palette, type, watermark, UI reference; idea decisions 6, 9, 22

#### Acceptance Criteria

- [ ] AC-001 `[device]`: The prototype has a Brand page showing the full logo (mark and the name "Wild Canine Studios") and the small mark alone, each on a light and on a dark background.
- [ ] AC-002 `[auto]`: The logo and the mark are SVG files in the prototype, and each is well-formed.
- [ ] AC-003 `[device]`: The Brand page shows the palette as swatches, each with its name, hex value and role (for example primary action, text, background, accent, error).
- [ ] AC-004 `[auto]`: Every text and background pair used in the prototype has a contrast ratio of at least 4.5:1 (3:1 for text of 24 px and larger), and the Brand page lists each pair with its ratio.
- [ ] AC-005 `[device]`: The Brand page shows the type scale (headings, body, small text, buttons) with the font names and sizes, and the same fonts are used on every page.
- [ ] AC-006 `[device]`: The Brand page shows the watermark (the mark and the studio name) on at least one light and one dark photo, and states its size, position and opacity. The photo stays easy to judge, and the watermark cannot be cropped off without losing a large part of the photo.
- [ ] AC-007 `[device]`: The Brand page shows the shared UI elements: primary and secondary buttons, a disabled button with its reason, text field, date field, select, checkbox, a field with an error, notices (info, success, warning, error), a card, a photo tile, and a selected photo tile.
- [ ] AC-008 `[device]`: The look follows idea decision 22: warm, playful and personal, led by the pet focus; portfolio entered through large category tiles; a plain packages page; one clear "Request a session" action.

### US-002: Public pages

**As a** visitor (a pet owner deciding whether to book)
**I want to** see the studio's work, packages and prices, and how to book
**So that** I can decide to request a session

**Requirements:** F-02 prototype: public pages

#### Acceptance Criteria

- [ ] AC-009 `[device]`: Every page has the same header (logo, navigation: Portfolio, Packages, About, FAQ, Contact; the "Request a session" button; the language switch) and the same footer (contact email info@wildcaninestudios.com, service area, social links as placeholders).
- [ ] AC-010 `[device]`: The home page shows a hero photo, a short welcome, the portfolio category tiles, a packages teaser with the three packages and their prices, the service area, and the "Request a session" action.
- [ ] AC-011 `[device]`: The portfolio page shows the categories as large tiles; opening one shows its photos in a grid; clicking a photo opens it larger, with next, previous and close.
- [ ] AC-012 `[device]`: The packages page shows Mini ($75, about 30 minutes, 5 photos), Classic ($110, about 1 hour, 15 photos) and Full gallery ($150, about 1 hour, every photo), the extra photo price ($10), the $20 deposit and its refund rule (kept if the client cancels, refunded if the studio cancels), and how it works from request to download.
- [ ] AC-013 `[device]`: The about page introduces the photographer, and the FAQ page answers at least: where sessions happen (on location, within 30 miles of Buffalo Grove), what to prepare, how long photos are kept (one year after delivery), how the deposit works, and when photos are delivered.
- [ ] AC-014 `[device]`: The contact page shows the email address, the service area, and a "Request a session" action.
- [ ] AC-015 `[device]`: The language switch shows English as current and Spanish as "coming soon"; choosing Spanish does not leave the page.

### US-003: Booking request

**As a** visitor
**I want to** request a session for my pet
**So that** the photographer can approve a time with me

**Requirements:** F-02 prototype: client path (booking request); idea decisions 1, 5, 11, 13, 20

#### Acceptance Criteria

- [ ] AC-016 `[device]`: The request form asks for: package, one to three preferred dates and times, session address, pet's name and kind, notes (optional), client name, email and phone. Required fields are marked.
- [ ] AC-017 `[device]`: The form states the service area (within 30 miles of Buffalo Grove) next to the address field, and that the photographer confirms the time before any payment.
- [ ] AC-018 `[device]`: Sending the form with a required field empty or an invalid email shows an error next to each wrong field and a summary at the top; nothing is sent.
- [ ] AC-019 `[device]`: Sending a complete form shows a "Request sent" page that explains the next steps: the photographer replies, then a $20 deposit link confirms the booking.
- [ ] AC-020 `[device]`: A sample "Booking approved" page (what the client reaches from the approval email) shows the agreed date, time, address and package, and a "Pay $20 deposit" action leading to the payment placeholder, then to a "Booking confirmed" page.

### US-004: Client gallery, selection and payment

**As a** client after my session
**I want to** see my photos, choose the ones for my package and pay the rest
**So that** I can download my photos

**Requirements:** F-02 prototype: client path (gallery, watermarked previews, selection, payment); idea decisions 2, 4, 6, 14, 17

#### Acceptance Criteria

- [ ] AC-021 `[device]`: The gallery opens with a code page: the client types the code from the email. A wrong code shows an error and lets the client try again; the sample code opens the gallery.
- [ ] AC-022 `[device]`: The gallery shows every photo of the sample session as a watermarked preview, with the package name, how many photos the package includes, how many are chosen, and the date the photos will be deleted.
- [ ] AC-023 `[device]`: The client selects and unselects photos; the count updates; a selected photo is clearly marked by more than colour; a photo can be opened larger with the watermark.
- [ ] AC-024 `[device]`: When the package count is reached, choosing one more offers two options: add it as an extra photo ($10) or upgrade to the next package (showing the difference). Full gallery has no limit.
- [ ] AC-025 `[device]`: A summary shows the package price, the $20 deposit already paid, the extras, and the balance; the numbers match the package rules (for example Classic with 2 extras: $110 − $20 + $20 = $110).
- [ ] AC-026 `[device]`: "Pay and download" leads to the payment placeholder, then to the download page.

### US-005: Download

**As a** client who has paid
**I want to** download my photos at full size without the watermark
**So that** I can keep and share them

**Requirements:** F-02 prototype: client path (download); idea decision 14

#### Acceptance Criteria

- [ ] AC-027 `[device]`: The download page lists the paid photos without the watermark, each with a download action, and a "Download all (zip)" action; it states the deletion date (one year after delivery) and that the link expires.
- [ ] AC-028 `[device]`: A sample "Link expired" page tells the client to ask for a new link and how (the email address).

### US-006: The prototype itself

**As a** studio owner
**I want to** open the prototype on a laptop or a phone and click through it
**So that** I can show it to the photographer for approval

**Requirements:** F-02 deliverable, desktop and phone, sample content and no back end

#### Acceptance Criteria

- [ ] AC-029 `[auto]`: The prototype is static HTML, CSS and JavaScript in `spec/design/features/F-02-brand-identity/prototype/`, opens from `prototype/index.html` with no build step and no server, and every internal link, image, stylesheet and script it references exists.
- [ ] AC-030 `[device]`: Every page works at desktop width (1280 px) and phone width (390 px): nothing overflows sideways, the navigation becomes a menu button on the phone, and the photo grids reflow.
- [ ] AC-031 `[device]`: A small, fixed note on every page says it is a prototype with sample data, and links to a start page listing every page and state of the prototype.
- [ ] AC-032 `[auto]`: The prototype contains only web copies of the photographer's photos (no file larger than 600 KB), and the original `photos/` folder is ignored by git.
- [ ] AC-033 `[device]`: Every action in the client's path leads somewhere: from the home page a person can reach the booking request, the approved booking, the gallery, the download page and back, by clicking only.

---

## Requirement Coverage

| Requirement (F-02 scope) | Covered by |
|---|---|
| Logo (full and small mark) | AC-001, AC-002 |
| Colour palette with contrast checked | AC-003, AC-004 |
| Type scale | AC-005 |
| Watermark (logo and name; size, place, opacity on light and dark photos) | AC-006 |
| UI reference (buttons, fields, cards, galleries, notices) | AC-007 |
| Brand tone (idea decision 22) | AC-008 |
| Prototype: public pages | AC-009 – AC-015 |
| Prototype: booking request | AC-016 – AC-020 |
| Prototype: gallery with watermarked previews, selection, payment | AC-021 – AC-026 |
| Prototype: download | AC-027, AC-028 |
| Desktop and phone | AC-030 |
| Sample content, no real back end | AC-020, AC-026, AC-031 |
| Static, no build step, in `prototype/` | AC-029, AC-032 |
| Clickable for the photographer's approval | AC-031, AC-033 |
