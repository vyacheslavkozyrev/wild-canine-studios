# User Stories — Public pages (F-06)

Feature entry: `spec/documents/features.md` → F-06
Requirements owned by this feature: the F-06 scope items listed in **Requirement Coverage**; idea decisions 20 (service area), 22 (plain pricing page, FAQ and what to prepare), 25 (About story by the owner, phone and Instagram as placeholders), 29–33 and 38 (the policy texts, drafts until the attorney's review), 35 (nothing invented), 36 (image descriptions, basic local search setup).

Decisions from Specify (owner, 2026-12-04):

- **D1 — Data behind read interfaces, with mocks for now.** The data the pages show comes from two read interfaces in `server`: a **catalog reader** (the active services and the pricing settings) and a **portfolio reader** (the best photos for the home page). F-06 delivers an in-memory mock of each; F-11 (services and prices) and F-10 (portfolio) add the database implementations behind the same interfaces and revalidate the pages when the data changes. Pages call the readers directly at build time and stay static.
- **D2 — Public HTTP endpoints for the same data.** `GET /api/services` and `GET /api/portfolio/featured` return what the readers return, as JSON. The pages do not call them (a static build cannot call its own API); they exist for later features and outside clients, and carry no personal data.
- **D3 — The mocks return real launch data.** The catalog mock returns the launch services and settings already in `core` (`LAUNCH_SERVICES`, `DEFAULT_PRICING_SETTINGS`; idea decision 17). The portfolio mock returns 6 of the photographer's own photos from the approved F-02 prototype (`prototype/photos/`), copied into `web` as web-size images, each with a description in both languages. Both are true, so the site can go live with them (idea decision 35).
- **D4 — Written text in Markdown files.** The home headline and intro, "How it works", About, FAQ, What to prepare, the contact text, the services page's explanations and the eight policy texts live in `source/apps/web/content/{en,es}/…` (policies under `content/{en,es}/policies/<id>.md`), one file per page part and language, read at build time (features.md, content management). The Spanish files are written by Claude (idea decision 16). About keeps the prototype's factual lines and a labelled placeholder for the owner's own story (idea decision 25).
- **D5 — Numbers in page texts come from the data; policy texts are literal.** A page text that states a price or a period (the deposit, the extra photo, the delivery days, the gallery days, the restoring fee, the referral discount) names a value field in the Markdown that is filled from the catalog reader at build time, so a price changed in F-11 is never contradicted by the FAQ. Policy texts are versioned (architecture decision 11): they state their numbers literally, and a change of a number is a new version.
- **D6 — Policy versions in front matter, the same in both languages.** Each policy file carries `version`, `status` (`draft` or `reviewed`) and `updated` (a date). The English and Spanish files of a policy carry the same three values, so a signature (F-15) records one version whichever language was signed. The policy texts move out of `spec/documents/policies.md`, which keeps the index and the notes for the attorney.
- **D7 — What to prepare is a section of the FAQ page.** It is the FAQ page's last section, with its own anchor (`/faq#prepare`, `/es/faq#prepare`), so the frame's navigation (F-05) stays as it is.
- **D8 — Studio details in one module, no street address.** The studio's name, email, owner's first name, site address (`https://wildcaninestudios.com`, architecture decision 24), phone and Instagram handle live in one studio settings module in `core`, next to `SERVICE_AREA`. Phone and Instagram are empty until the owner supplies them and are shown as labelled placeholders (idea decision 25). No street address exists anywhere on the site or in its structured data (idea decision 29).

The pages follow the approved F-02 prototype (`spec/design/features/F-02-brand-identity/prototype/`: `index.html`, `services.html`, `about.html`, `faq.html`, `contact.html`, `policy.html`) inside the F-05 frame, and the screens approved in the UX step of this feature.

## Out of Scope

- The holiday offer's content: dates, slots, the delivery date and its band on the home and services pages (F-12). F-06 leaves its place on the home page, empty when there is no offer.
- The database implementations of the readers, the admin screens that edit services, prices and photos, and revalidating pages when data changes (F-10, F-11).
- The portfolio page and its filters (F-10); the reviews page (F-22); the booking form (F-14). Their routes stay F-05 stubs.
- Signing the session rules and the release, and recording the version signed (F-15). F-06 provides the version of each policy for it to read.
- Editing written text in the admin area (not in the MVP; a text change is a commit and a deploy).
- A contact form: the contact page gives the email address (idea decision 36 needs spam protection on every public form; none is added here).
- The owner's Google Business Profile (set up outside the site, idea decision 36), and search engine pages beyond the basic setup (F-30).
- The attorney's review of the policy texts, and the owner's phone number, Instagram handle, About story and retention periods: placeholders until supplied.
- A professional review of the Spanish texts (Claude writes them, idea decision 16).

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-06 AC-003`).

### US-001: Studio data behind read interfaces and endpoints

**As a** developer
**I want to** read services, prices and the best photos through one interface each, with a mock until the database comes
**So that** the pages are built now and F-10 and F-11 only swap the source

**Requirements:** F-06 content management (pages that show data read it from the database); D1, D2, D3

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: `server` exports a catalog reader with two operations: the active services in their sort order, and the pricing settings; and a portfolio reader with one operation: the best photos in their order. Each photo has an id, an image path, its width and height in pixels, and a description in English and Spanish. The pages and the endpoints get the readers from one place, so swapping the implementation changes both.
- [ ] AC-002 `[auto]`: The catalog mock returns the services of `LAUNCH_SERVICES` that are active, ordered by `sortOrder`, and `DEFAULT_PRICING_SETTINGS`; given a list with an inactive service and services out of order, the reader leaves the inactive one out and sorts the rest. Every service and the settings it returns pass `core`'s validation (`validateService`, `validatePricingSettings`).
- [ ] AC-003 `[auto]`: The portfolio mock returns 6 photos; each image file exists in `source/apps/web/public/`, is a JPEG or WebP of at most 1600 px on its longer side and at most 400 KB, and has a non-empty description in both languages that differs between them.
- [ ] AC-004 `[auto]`: `GET /api/services` answers 200 with JSON: the active services (id, name and description in both languages, session minutes, photo count, price in cents, availability) and the deposit, extra photo price (cents), referral discount percent and delivery days. `GET /api/portfolio/featured` answers 200 with JSON: the best photos (id, image address, width, height, descriptions in both languages). Both equal what the readers return.
- [ ] AC-005 `[auto]`: Both endpoints answer any method other than `GET` (and `HEAD`) with 405; their responses contain no field other than those of AC-004 (no settings beyond those four, no booking, client or storage data), and send a `Cache-Control` header that lets a browser cache them.

### US-002: The home page

**As a** visitor
**I want to** see what the studio offers, a few photos and a clear way to book, on the first page
**So that** I can decide quickly whether to book

**Requirements:** F-06 home (headline, best photos, services, the "Book a session" action, a place for the holiday offer)

#### Acceptance Criteria

- [ ] AC-006 `[auto]`: The home page (`/`, `/es`) shows, in this order: a level-one heading and intro text from the home Markdown file of its language; a "Book a session" link to the booking page and a "See the work" link to the portfolio page; the place for the holiday offer; "Our work" with the best photos; "Services"; "How it works"; and "Where we shoot". All links point to pages of the current language.
- [ ] AC-007 `[auto]`: "Our work" shows each photo the portfolio reader returns, in its order, with its description in the current language as the image's text alternative and its width and height set, and a link to the portfolio page. With a reader that returns no photos, the section shows a labelled placeholder ("Photos coming soon", Spanish "Fotos próximamente") and the link, and no image.
- [ ] AC-008 `[auto]`: "Services" lists every service the catalog reader returns, in its order, with its name, price, session length and photo count in the current language, and a link to the services page; a service added to or removed from the reader appears in or disappears from the list with no change to the page's code.
- [ ] AC-009 `[auto]`: The place for the holiday offer renders nothing while no offer is given to it (no heading, no empty box, no landmark); given an offer component, it renders it between the intro and "Our work". F-12 fills it.
- [ ] AC-010 `[auto]`: "How it works" shows four steps from the home Markdown file; the amounts and periods it states (deposit, delivery days, gallery days) are filled from the catalog reader (D5): with a mock whose deposit is $25, the page says $25. "Where we shoot" shows the service area statement from `core` (`SERVICE_AREA.statement`) in the current language.

### US-003: The services and prices page

**As a** visitor
**I want to** read every service with its price, what it includes and how the deposit works, on one plain page
**So that** I know the full price before I book

**Requirements:** F-06 services and prices (Holiday mini, Gotcha Day, Standard, extra photo, prints on request, deposit and its refund rule, delivery times, read from the service data); idea decision 22

#### Acceptance Criteria

- [ ] AC-011 `[auto]`: The services page (`/services`, `/es/services`) shows each service from the catalog reader, in its order, with its name and description in the current language, its session length in minutes, its photo count, its price, and a link to the booking page with the service named in the address (`/book?service=<id>`, `/es/book?service=<id>`).
- [ ] AC-012 `[auto]`: Prices are shown in US dollars with the `$` sign, in both languages: whole dollars without cents (`$100`, `$175`), other amounts with two decimals (`$12.50`). Formatting never computes a price: it shows the cents the reader returns.
- [ ] AC-013 `[auto]`: The page explains, from its Markdown file with the values of D5: extra photos at the extra photo price, added when choosing photos; that raw files are not included; prints as an optional add-on quoted on request, with a link to the contact page; the deposit amount, that it counts towards the price, and its rules (kept if the client cancels, refunded in full if the studio cancels or declines, one free reschedule with 48 hours' notice, weather moves free); the referral discount percent; and delivery within the delivery days of the session, holiday minis by the date announced with the holiday dates. It links to the booking policies page.
- [ ] AC-014 `[auto]`: With a catalog mock whose prices, deposit, extra photo price, referral percent and delivery days all differ from the launch values, every amount and period on the services page shows the mock's value and none shows a launch value.

### US-004: About, FAQ and what to prepare

**As a** visitor
**I want to** learn who the photographer is, get answers to common questions and know how to prepare my dog
**So that** I feel confident booking

**Requirements:** F-06 about the photographer (the owner's text, or a labelled placeholder), FAQ and "what to prepare for the session"; idea decisions 22, 25, 35; D4, D7

#### Acceptance Criteria

- [ ] AC-015 `[auto]`: The About page (`/about`, `/es/about`) shows the heading and the factual text of its Markdown file (a part-time business, based in Buffalo Grove, on location, calm handling and fast delivery), a labelled placeholder for the owner's story ("Placeholder: Timofey's story, to be added", Spanish "Pendiente: la historia de Timofey, se añadirá"), and a "Book a session" link. It shows no years of experience, awards, clients or partners (idea decision 35).
- [ ] AC-016 `[auto]`: The FAQ page (`/faq`, `/es/faq`) shows every question of its Markdown file, in the file's order, each as a heading followed by its answer, all in the server-rendered HTML (no answer hidden behind script). The questions cover at least: where sessions take place, how to book, safety rules, the deposit and rescheduling, delivery, how long the gallery is open, raw files, printing and sharing, and how to ask something else (the studio email as a `mailto:` link).
- [ ] AC-017 `[auto]`: The FAQ page ends with the "What to prepare for the session" section from its own Markdown file, a heading with the id `prepare`, so `/faq#prepare` and `/es/faq#prepare` lead to it.
- [ ] AC-018 `[auto]`: The amounts and periods the FAQ states (deposit, delivery days, gallery days, restoring fee, extra photo price) are filled from the catalog reader (D5); the FAQ's answers about safety and about printing link to the session rules and the gallery rules pages of the current language.

### US-005: The contact page and studio details in one place

**As a** visitor
**I want to** find the studio's email, phone, Instagram and where it works on one page
**So that** I can get in touch the way I prefer

**Requirements:** F-06 contact (email, phone, Instagram, service area); content management (studio details in one studio settings module); D8

#### Acceptance Criteria

- [ ] AC-019 `[auto]`: `core` exports one studio settings module with the studio name, email (info@wildcaninestudios.com), the owner's first name, the site address (`https://wildcaninestudios.com`), the phone and the Instagram handle; phone and handle are empty at launch. It has no street address field. The footer (F-05), the contact page, the structured data and every `mailto:` link of the pages take these details from it, and no component or Markdown file writes the email address itself (a test searches them).
- [ ] AC-020 `[auto]`: The contact page (`/contact`, `/es/contact`) shows the intro text of its Markdown file; the email as a `mailto:` link; the phone and Instagram as labelled placeholders while they are empty, and as a `tel:` link and a link to the Instagram profile once the settings hold them (checked with settings that hold a sample number and handle); the service area statement from `core`; a "Book a session" link; and the prints text with an "Ask for a prints quote" link to the studio email with a subject line in the current language.
- [ ] AC-021 `[auto]`: No public page shows a phone number, an Instagram handle, a street address or a ZIP code that is not in the studio settings (idea decisions 29, 35); with the launch settings no phone number or handle appears anywhere.

### US-006: The eight policy pages, as versioned drafts

**As a** visitor or client
**I want to** read every policy of the studio in my language, and see that it is a draft and which version it is
**So that** I know the rules I agree to and which text a signature refers to

**Requirements:** F-06 the eight policy pages (booking policies, session rules and safety, liability, photo release, gallery and download rules, review policy, site terms, privacy), marked as drafts until the attorney's review; content management (policy files with `version` and `status`); idea decisions 29–33, 38; D4, D6

#### Acceptance Criteria

- [ ] AC-022 `[auto]`: Each of the eight policy pages (`/policies/<id>`, `/es/policies/<id>`) shows the text of `content/<locale>/policies/<id>.md`: its title as the level-one heading, then its version and its updated date in the current language, then the body. The English bodies say the same as the texts of `spec/documents/policies.md` §1–§8 at v0.1, and `policies.md` no longer holds the texts (it keeps the index, the status line and §9, the notes for the attorney, and points to the files).
- [ ] AC-023 `[auto]`: Every policy file has front matter with `title`, `version` (`v` followed by numbers, such as `v0.1`), `status` (`draft` or `reviewed`) and `updated` (a calendar date), checked by a schema in `core`; a file with a missing or invalid field fails the test naming the file and the field. The English and Spanish files of each policy have the same `version`, `status` and `updated`.
- [ ] AC-024 `[auto]`: A policy whose status is `draft` shows a banner above its text: "Draft — under legal review. This text has not been reviewed by an attorney yet." (Spanish "Borrador — en revisión legal. Este texto aún no ha sido revisado por un abogado."); a policy whose status is `reviewed` shows no banner (checked with a sample file). At launch all eight are `draft`.
- [ ] AC-025 `[auto]`: `web` exports a function that returns the current version of a policy (for F-15 to record with a signature); it returns the version in the policy's files, and is the same for both languages.
- [ ] AC-026 `[auto]`: Each policy page has a list of links to the eight policies in the F-05 order, with the current one marked (`aria-current="page"`) and not a link to itself.
- [ ] AC-027 `[auto]`: Items the owner still supplies (the phone, the Instagram handle, the retention periods) appear in the policy files as named placeholders and are shown as labelled placeholders, never as raw brackets; blanks filled in at signing (full name, date, partner or shelter name, the child's first names) are shown as blanks in the photo release text. No page shows a `[` … `]` bracket from a policy file.

### US-007: Written text kept in Markdown files

**As a** developer
**I want to** keep each page's written text in one Markdown file per language, read at build time
**So that** a text change is one commit, the pages stay static and no page is half translated

**Requirements:** F-06 content management (written text in Markdown files, read at build time; short labels stay in `messages/*.json`; a Markdown renderer added to `architecture.md` §5); F-06 in both languages; idea decision 16; D4, D5

#### Acceptance Criteria

- [ ] AC-028 `[auto]`: Every content file has a counterpart with the same path in the other language (`content/en/…` ↔ `content/es/…`), no file is empty, and every file is used by a page; a test fails naming any file missing in one language or not used. Each Spanish file's body differs from the English one.
- [ ] AC-029 `[auto]`: The content pages are built statically: home, services, about, FAQ, contact and the eight policy pages, in both languages, are prerendered at build time and read no file at request time.
- [ ] AC-030 `[auto]`: The Markdown renderer renders headings, paragraphs, emphasis, lists, links and tables (the privacy policy has one); raw HTML written in a content file is not rendered as HTML (a `<script>` in a sample file shows as text or is removed, never runs); a value field (D5) with no value fails the build naming the field instead of showing an empty or raw field.
- [ ] AC-031 `[auto]`: Every link inside the content files leads to a page of the same language that answers 200 (an English file to `/…`, a Spanish file to `/es/…`), to a `mailto:` of the studio email, or to an anchor on such a page; a test fails naming any other link.
- [ ] AC-032 `[auto]`: Labels the pages add around the content (section headings such as "Our work", buttons, the draft banner, placeholders, the version line, accessible names) come from `messages/en.json` and `messages/es.json`, and the F-05 message checks (same keys, no empty value, no Spanish copy of an English value) still pass with the new keys.
- [ ] AC-033 `[auto]`: The Markdown library chosen is added to `architecture.md` §5 (Technology) with its reason before the code depends on it, and `features.md` and `policies.md` point to the content files.
- [ ] AC-034 `[device]`: The owner (or a Spanish-speaking reader) reads the Spanish home, services, about, FAQ, contact and policy pages and confirms the texts are natural, use "usted" consistently, and say the same as the English (idea decision 16).

### US-008: Basic local search setup

**As a** studio owner
**I want to** each page to have a clear title and description, the business described for search engines, and a sitemap
**So that** pet owners nearby can find the studio

**Requirements:** F-06 basic local search setup (titles and descriptions, LocalBusiness structured data, sitemap and robots file); image descriptions on every photo; idea decision 36; D8

#### Acceptance Criteria

- [ ] AC-035 `[auto]`: Every page of the public site (the F-05 list, in both languages) has a document title of the form "<page name> — Wild Canine Studios" (home: a title that names the studio, pet photography and Buffalo Grove), and a meta description in its language of 50 to 160 characters, unique across the pages of that language; the home, services, about, FAQ, contact and policy pages have descriptions of their own content.
- [ ] AC-036 `[auto]`: Every page has a canonical link to its own absolute address on `https://wildcaninestudios.com` (the address of its language), alongside the F-05 `hreflang` links, which also use absolute addresses.
- [ ] AC-037 `[auto]`: The home page, in both languages, contains one JSON-LD block of type `LocalBusiness` (or a subtype for photographers, if schema.org has one fitting): the studio name, the site address, the email, the logo image address, the description in the page's language, an address with only the town, state and country (Buffalo Grove, IL, US; no street address and no postal code), the area served as Buffalo Grove and the 30-mile radius from `SERVICE_AREA`, and the services as offers with their prices in USD from the catalog reader. It has no `telephone` and no Instagram link while the settings hold none, and includes them once they do.
- [ ] AC-038 `[auto]`: `/sitemap.xml` lists every page of the public site in both languages with absolute addresses, each with its other-language alternate, and nothing under `/api`, the admin area or the client gallery.
- [ ] AC-039 `[auto]`: `/robots.txt` allows the public site, disallows `/api/`, the admin area and the client gallery, and names the sitemap's absolute address.
- [ ] AC-040 `[auto]`: Every image on every public page, in both languages, has a text alternative: a photo has a non-empty description in the page's language; an image that only decorates has an empty one and is hidden from screen readers. A test fails naming any image without one.
- [ ] AC-041 `[device]`: After the first deployment, the home page in each language passes a structured data test (Google's Rich Results Test or the Schema.org validator) for `LocalBusiness` with no errors, and `/sitemap.xml` and `/robots.txt` open on the live domain.

### US-009: The pages look like the approved screens

**As a** studio owner
**I want to** the public pages to match the approved prototype and screens on a phone and a desktop
**So that** the real site looks as designed and reads well everywhere

**Requirements:** F-06 pages in both languages, mobile first within the F-05 frame; idea decision 36 (contrast, keyboard, fast on a phone)

#### Acceptance Criteria

- [ ] AC-042 `[auto]`: Every text and background colour pair the new pages use (including the draft banner, placeholders and price labels) has a contrast ratio of at least 4.5:1 (3:1 for text of 24 px and larger), computed from the token values; the pages' CSS Modules use the design tokens, not literal colours.
- [ ] AC-043 `[device]`: At 1280 × 800 and 390 × 844, in both languages, the home, services, about, FAQ, contact and one policy page match the approved screens: no horizontal scrolling, no text overlapping or clipped, photos keep their proportions, prices line up, and touch targets are at least 44 px high on the phone.
- [ ] AC-044 `[device]`: Every link and button of the new pages can be reached and used with the keyboard alone, in reading order, with a visible focus outline.
- [ ] AC-045 `[device]`: The home and services pages, in the production build on a phone profile (Lighthouse mobile), score at least 90 for performance, accessibility and search.

---

## Requirement Coverage

| Requirement | Covered by |
|---|---|
| F-06 home: headline, best photos, services, "Book a session", a place for the holiday offer | AC-006, AC-007, AC-008, AC-009, AC-010 |
| F-06 services and prices: Holiday mini, Gotcha Day, Standard, extra photo, prints on request, deposit and its refund rule, delivery times, read from the service data | AC-011, AC-012, AC-013, AC-014 |
| F-06 about the photographer (the owner's text, or a labelled placeholder) | AC-015 |
| F-06 FAQ and "what to prepare for the session" | AC-016, AC-017, AC-018 |
| F-06 contact: email, phone, Instagram, service area | AC-020, AC-021 |
| F-06 the eight policy pages, marked as drafts until the attorney's review | AC-022, AC-024, AC-026, AC-027 |
| F-06 image descriptions on every photo | AC-003, AC-007, AC-040 |
| F-06 local search: titles and descriptions | AC-035, AC-036 |
| F-06 local search: LocalBusiness structured data | AC-037, AC-041 |
| F-06 local search: sitemap and robots file | AC-038, AC-039, AC-041 |
| F-06 in both languages | AC-028, AC-032, AC-034 |
| Content: pages that show data read it from the database (via readers, D1–D3) | AC-001, AC-002, AC-003, AC-004, AC-005, AC-008, AC-014 |
| Content: written text in Markdown files, read at build time, static pages | AC-028, AC-029, AC-030, AC-031 |
| Content: policy files carry `version` and `status`; draft banner from `status`; version for signatures | AC-023, AC-024, AC-025 |
| Content: policy texts move from `policies.md` into the files | AC-022, AC-033 |
| Content: studio details in one studio settings module in `core` | AC-019 |
| Content: short labels stay in `messages/*.json` | AC-032 |
| Content: a Markdown renderer added to `architecture.md` §5 | AC-033 |
| D5 numbers in page texts from the data | AC-010, AC-013, AC-014, AC-018 |
| Idea decision 35: nothing invented | AC-003, AC-015, AC-021 |
| Idea decision 36: contrast, keyboard, fast on a phone | AC-042, AC-043, AC-044, AC-045 |
