# User Stories — Site frame and languages (F-05)

Feature entry: `spec/documents/features.md` → F-05
Requirements owned by this feature: the F-05 scope items listed in **Requirement Coverage**; idea decisions 8 (English and Spanish), 16 (Spanish texts by Claude), 21 (English first), 25 (phone and Instagram as labelled placeholders), 36 (accessible contrast, keyboard-friendly, fast on a phone).

Decisions from Specify (owner, 2026-12-04):

- **D1 — Stub pages.** F-05 creates every page the frame links to, in both languages: home, Portfolio, Services, About, Reviews, FAQ, Contact, Book a session and the eight policy pages. Each stub shows its page title and a labelled "Coming soon" placeholder; their own features replace the bodies: F-06 (home, services, about, FAQ, contact, policy pages), F-10 (portfolio), F-22 (reviews) and F-14 (booking request). Every link in the frame works from the first release.
- **D2 — Same slugs in both languages.** A Spanish page has the English page's path with `/es` in front (`/services` ↔ `/es/services`, `/` ↔ `/es`); only the texts are translated.
- **D3 — The address decides the language.** `/` and its pages are always English, `/es` and its pages always Spanish. No detection from the browser's language, no language cookie and no redirect between languages (`next-intl` locale detection off).

The frame follows the approved F-02 prototype (`spec/design/features/F-02-brand-identity/prototype/`, `screens.md` "Layout"): sticky header, page width 1180 px, dark footer, menu button below 1024 px (amended at the UX approval; the prototype used 760 px). Brand colours, type and the logo come from the prototype's `styles.css` and SVG files.

## Out of Scope

- Page content: home, services and prices, about, FAQ, contact and the policy texts (F-06); the portfolio (F-10); the reviews page (F-22); the booking form (F-14). F-05 delivers their routes as stubs (D1).
- Page titles and descriptions for search engines beyond each stub's title, structured data, the sitemap and the robots file (F-06).
- The admin frame and admin sign-in (F-08); the client gallery's pages (F-18).
- Email templates in both languages (F-09).
- Languages other than English and Spanish; automatic language detection or a remembered language choice (D3).
- Translated paths (D2).
- The studio's real phone number and Instagram handle: labelled placeholders until the owner supplies them (idea decision 25); adding them later is a text change.
- A professional review of the Spanish texts (Claude writes them, idea decision 16).

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-05 AC-003`).

### US-001: The shared header

**As a** visitor
**I want to** see the same header on every page, with the studio's logo, the main navigation and a clear "Book a session" button
**So that** I can find my way and start a booking from anywhere

**Requirements:** F-05 shared layout, header

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: Every page of the public site (D1 list, in both languages) renders one header with: the logo (the mark and "Wild Canine Studios") linking to the home page of the current language; a navigation landmark labelled "Main" (Spanish "Principal") with links, in this order, to Portfolio, Services, About, Reviews, FAQ and Contact; the language switch (US-004); and a "Book a session" link to the booking page.
- [ ] AC-002 `[auto]`: Every header link points to a page of the current language: on an English page to `/portfolio`, `/services`, `/about`, `/reviews`, `/faq`, `/contact`, `/book` and `/`; on a Spanish page to the same paths with `/es` in front.
- [ ] AC-003 `[auto]`: On the page a navigation link leads to, that link carries `aria-current="page"`, and no other navigation link does; on the home page, the booking page and policy pages no navigation link carries it.
- [ ] AC-004 `[auto]`: Every page starts with a "Skip to content" link (Spanish "Saltar al contenido") as the first focusable element, and it moves focus to the page's `main` element.
- [ ] AC-005 `[device]`: At 1280 px the header matches the approved prototype: it stays at the top while the page scrolls, the logo is on the left, the navigation in the middle, the language switch and the "Book a session" button (rust, pill-shaped; Spanish "Reservar sesión") on the right, all on one line in both languages, with no text breaking over two lines; the navigation is 16 px with the same link padding in both languages.

### US-002: The shared footer

**As a** visitor
**I want to** see the studio's contact details, service area and policy links at the bottom of every page
**So that** I can reach the studio and read its rules from any page

**Requirements:** F-05 shared layout, footer; idea decisions 20, 23, 25

#### Acceptance Criteria

- [ ] AC-006 `[auto]`: Every page renders one footer with: the logo on a dark background; the message "Calm handling of dogs and fast delivery." in the current language; the service area statement taken from `core` (`SERVICE_AREA.statement`) in the current language; the email address info@wildcaninestudios.com as a `mailto:` link; and the phone and Instagram each shown as a labelled placeholder ("Placeholder: to be added", Spanish "Pendiente: se añadirá"), not as a number or handle.
- [ ] AC-007 `[auto]`: The footer links to the eight policy pages, in this order and with these English names: Booking policies, Session rules and safety, Liability, Photo release, Gallery and download rules, Review policy, Site terms, Privacy policy; at `/policies/booking`, `/policies/rules`, `/policies/liability`, `/policies/release`, `/policies/gallery`, `/policies/reviews`, `/policies/terms` and `/policies/privacy`, with `/es` in front on Spanish pages.
- [ ] AC-008 `[auto]`: No page of the frame shows a phone number, an Instagram handle, a street address or any other studio detail that is not in the texts of US-006 or in `core` (idea decision 35).
- [ ] AC-009 `[device]`: At 1280 px the footer matches the approved prototype: dark background, four columns (logo and message, service area, contact, policies), the placeholders readable on the dark background, nothing overlapping or breaking awkwardly, in both languages.
- [ ] AC-037 `[device]`: When a page's content is shorter than the window, the footer sits at the bottom of the window with no gap under it; when the content is longer, the footer follows the content. Checked on a stub page and the not-found page at 1280 × 800 and 390 × 844, in both languages. The layout makes the page column at least the window's height and lets `main` take the free space (an automated test checks these rules in the CSS).

### US-003: Mobile first, from phone to desktop

**As a** visitor on a phone
**I want to** use the header, the menu and the footer comfortably on a small screen
**So that** I can browse and book from my phone

**Requirements:** F-05 mobile first, from phone to desktop; idea decision 36

#### Acceptance Criteria

- [ ] AC-010 `[auto]`: At widths below 1024 px the header shows the logo, the language switch and a "Menu" button (Spanish "Menú") with `aria-expanded="false"` and `aria-controls` naming the navigation; the navigation and the "Book a session" link are hidden behind the button. Activating it shows them, sets `aria-expanded="true"` and changes its label to "Close" (Spanish "Cerrar"); activating it again hides them and restores the label.
- [ ] AC-011 `[auto]`: With the menu open, the page under it is dimmed; pressing Escape or tapping the dimmed page closes the menu and returns focus to the menu button; following a link in the menu closes it.
- [ ] AC-012 `[auto]`: Every link of the header, the menu and the footer is in the server-rendered HTML of the page, not added by script; only opening and closing the menu needs JavaScript.
- [ ] AC-013 `[device]`: On a phone (390 × 844) and a tablet (768 px wide), in both languages, there is no horizontal scrolling; the header fits on one line with the logo, the language switch and the menu button, each control at least 44 px high; the opened menu lists the links one under another with touch targets at least 44 px high; the footer columns stack in one column; text is readable without zooming.
- [ ] AC-014 `[device]`: From 1024 px to 1279 px the header uses its compact desktop layout (the mark alone, navigation at 15 px) and the footer its four columns, without overlapping or clipping, in both languages.
- [ ] AC-015 `[device]`: Every control of the frame (logo, navigation links, language switch, "Book a session", menu button, footer links) can be reached and used with the keyboard alone, in a logical order, with a visible focus outline.

### US-004: English and Spanish, with a language switch that keeps the page

**As a** Spanish-speaking visitor
**I want to** switch the site to Spanish on any page and stay on the same page
**So that** I can read everything in my language without starting over

**Requirements:** F-05 English at `/` and Spanish at `/es/` (`next-intl`), language switch that keeps the current page, English by default; idea decisions 8, 21; D2, D3

#### Acceptance Criteria

- [ ] AC-016 `[auto]`: Every page of the D1 list answers in English at its path (`/`, `/portfolio`, …, `/policies/privacy`) and in Spanish at the same path with `/es` in front (`/es`, `/es/portfolio`, …, `/es/policies/privacy`); the `html` element has `lang="en"` on English pages and `lang="es"` on Spanish pages.
- [ ] AC-017 `[auto]`: A request to `/` or any English page answers in English whatever the browser's `Accept-Language` header says (for example `es-MX,es;q=0.9`): no redirect to `/es`, and no language cookie is set (D3). A request to an `/es` page answers in Spanish whatever that header says.
- [ ] AC-018 `[auto]`: `/en` and any path starting with `/en/` do not serve a duplicate English site: they redirect permanently to the same path without `/en`, or answer not found.
- [ ] AC-019 `[auto]`: The language switch shows two choices, "EN" and "ES", in a group labelled "Language" (Spanish "Idioma"); the current language is marked (`aria-current="true"` or `aria-pressed="true"`) and is not a link to itself; the other choice is a link with an accessible name in its own language ("English", "Español") and a `hreflang` attribute.
- [ ] AC-020 `[auto]`: The switch keeps the page: on `/services` it links to `/es/services`, on `/es/services` to `/services`, on `/` to `/es` and on `/es` to `/`, and the same for every page of the D1 list; a query string on the current address is kept.
- [ ] AC-021 `[auto]`: Every page names its other-language version for search engines: `<link rel="alternate" hreflang="en">` and `hreflang="es"` with the two addresses of the page, and `hreflang="x-default"` with the English address.
- [ ] AC-022 `[auto]`: An address that is not a page answers with status 404 and a not-found page inside the frame, in English for addresses outside `/es` and in Spanish for addresses under `/es/`, with a link to the home page of that language.
- [ ] AC-023 `[device]`: In a real browser, on a phone and on a desktop, switching language on three different pages (for example the home page, Services and one policy page) shows the same page in the other language, with the header, footer and page title translated, and the browser's back button returns to the previous language.

### US-005: Stub pages for everything the frame links to

**As a** visitor
**I want to** every link in the header and footer to open a page, even before its content is written
**So that** I never land on a broken link

**Requirements:** F-05 shared layout (navigation and policy links); D1

#### Acceptance Criteria

- [ ] AC-024 `[auto]`: Each page of the D1 list — home, Portfolio, Services, About, Reviews, FAQ, Contact, Book a session, and the eight policy pages — renders inside the frame with a level-one heading that is its name in the current language, a document title of the form "<page name> — Wild Canine Studios" (the home page: "Wild Canine Studios"), and a labelled placeholder saying the page is coming soon ("Coming soon", Spanish "Próximamente"). The booking page alone adds one line, "Until booking opens, write to info@wildcaninestudios.com" (Spanish "Mientras tanto, escríbanos a info@wildcaninestudios.com"), with the address as a `mailto:` link.
- [ ] AC-025 `[auto]`: Every link in the header and footer of every page, in both languages, leads to a page that answers with status 200; none leads to a not-found page.
- [ ] AC-026 `[auto]`: The stub pages show no invented content: no photos of past work, prices, reviews, policy wording or studio details beyond the frame's texts (idea decision 35).

### US-006: All texts in one place per language

**As a** developer
**I want to** keep every text of the site in one message file per language, with the Spanish texts written alongside the English ones
**So that** a page is never half translated and a text change is made in one place

**Requirements:** F-05 all texts kept in one place per language, the Spanish texts written by Claude; idea decision 16

#### Acceptance Criteria

- [ ] AC-027 `[auto]`: The site's texts live in one message file per language, `messages/en.json` and `messages/es.json` in `source/apps/web/`, loaded through `next-intl`; the frame, the stubs and the not-found page take every visible text and every accessible name from them.
- [ ] AC-028 `[auto]`: The two message files have exactly the same set of keys, and no value is empty; a test fails naming any key that is missing from one file, empty, or present in only one.
- [ ] AC-029 `[auto]`: No component of the frame, the stubs or the not-found page contains a visible English or Spanish sentence written in its code: a test renders each of them in Spanish and finds none of the English texts of `messages/en.json` (brand names such as "Wild Canine Studios" and the email address excepted).
- [ ] AC-030 `[auto]`: Every Spanish value differs from its English value, except an allow-list of texts that are the same in both languages (brand name, email address, "FAQ" if kept, "EN"/"ES"); a test fails naming any other key whose Spanish value is a copy of the English.
- [ ] AC-031 `[device]`: The owner (or a Spanish-speaking reader) reads the Spanish frame and stub pages and confirms the texts are natural, use "usted" consistently, and say the same as the English (idea decision 16).

### US-007: The brand applied to the frame

**As a** studio owner
**I want to** see the frame in the approved brand colours, type and logo
**So that** the real site looks like the approved prototype

**Requirements:** F-05 shared layout from the brand; idea decision 36 (accessible contrast, fast loading)

#### Acceptance Criteria

- [ ] AC-032 `[auto]`: The brand's colours, type sizes, spacing and radii are defined once as design tokens (CSS custom properties) with the values of the approved prototype's `styles.css`, and the frame's CSS Modules use the tokens, not literal colour values.
- [ ] AC-033 `[auto]`: The logo, the mark and the logo on dark are served as SVG files copied from the approved prototype; each logo image in the frame has a text alternative ("Wild Canine Studios"), and the logo link's accessible name says it leads home ("Wild Canine Studios, home", Spanish "Wild Canine Studios, inicio").
- [ ] AC-034 `[auto]`: Every text and background colour pair used by the frame has a contrast ratio of at least 4.5:1 (3:1 for text of 24 px and larger), computed from the token values.
- [ ] AC-035 `[auto]`: The brand fonts are served by the site itself (no request to a third-party font service at page load), with a fallback font so text shows while they load.
- [ ] AC-036 `[device]`: Side by side with the approved prototype at 1280 px and at 390 px, the header and footer of the real site look the same: colours, fonts, logo, spacing and button shapes.

---

## Requirement Coverage

| Requirement | Covered by |
|---|---|
| F-05 shared layout from the brand | AC-032, AC-033, AC-034, AC-035, AC-036 |
| F-05 header: logo, navigation, "Book a session" button | AC-001, AC-002, AC-003, AC-004, AC-005 |
| F-05 footer: email, phone, Instagram, service area, policy links | AC-006, AC-007, AC-008, AC-009, AC-037 |
| F-05 mobile first, from phone to desktop | AC-010, AC-011, AC-012, AC-013, AC-014, AC-015 |
| F-05 English at `/` and Spanish at `/es/` (`next-intl`) | AC-016, AC-018, AC-022 |
| F-05 language switch on every page that keeps the current page | AC-019, AC-020, AC-021, AC-023 |
| F-05 English by default (idea decision 21) | AC-017 |
| F-05 all texts kept in one place per language | AC-027, AC-028, AC-029 |
| F-05 Spanish texts written by Claude (idea decision 16) | AC-030, AC-031 |
| D1 stub pages for every link | AC-024, AC-025, AC-026 |
| Idea decision 25: phone and Instagram as labelled placeholders | AC-006 |
| Idea decision 35: nothing invented | AC-008, AC-026 |
| Idea decision 36: contrast, keyboard, phone | AC-013, AC-015, AC-034, AC-035 |
