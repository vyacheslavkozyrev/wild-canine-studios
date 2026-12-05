# Screens — Public pages (F-06)

Stories: `spec/specifications/F-06-public-pages/stories.md`. The pages sit inside the approved F-05 frame (`spec/design/features/F-05-site-frame-and-languages/`: header, footer, breakpoints, tokens) and follow the approved F-02 prototype (`spec/design/features/F-02-brand-identity/prototype/`: `index.html`, `services.html`, `about.html`, `faq.html`, `contact.html`, `policy.html`). All screens on one page: `index.html`.

Desktop screens are 1280 px wide, phone screens 390 px (architecture §5 "Screens"). Each is drawn full-page, so its height is the page's height; screens 03, 08 and 13 show only the part of the page that differs. Blue numbered markers, blue dashed lines and the blue notes box under each page are review notes, not part of the page. Photos are drawn as sand boxes holding their description (the image's `alt`); the real pages show the photographer's photos from the portfolio mock (D3).

## Screens

| # | File | Screen and state | Criteria shown |
|---|---|---|---|
| 01 | `01-desktop-en-home.svg` | Desktop, English, `/`: intro, the holiday offer's place (empty), "Our work" with the 6 mock photos, services, how it works, where we shoot | AC-006, AC-007, AC-008, AC-009, AC-010, AC-019, AC-035, AC-036, AC-037, AC-040, AC-042, AC-043 |
| 02 | `02-phone-es-home.svg` | Phone, Spanish, `/es`: the home page in one column, photos in rows of two | AC-006, AC-007, AC-008, AC-009, AC-010, AC-034, AC-040, AC-043 |
| 03 | `03-desktop-en-home-no-photos.svg` | Desktop, English, `/`: state, the portfolio reader returns no photos; "Our work" shows a labelled placeholder | AC-007, AC-009 |
| 04 | `04-desktop-en-services.svg` | Desktop, English, `/services`: services with "Book this session" (one focused), extras, deposit, referral, prints, delivery | AC-011, AC-012, AC-013, AC-014, AC-042, AC-043, AC-044 |
| 05 | `05-phone-es-services.svg` | Phone, Spanish, `/es/services`: the same page in one column | AC-011, AC-012, AC-013, AC-034, AC-043 |
| 06 | `06-desktop-en-about.svg` | Desktop, English, `/about`: factual text, labelled placeholder for the owner's story, "Book a session" | AC-015, AC-043 |
| 07 | `07-desktop-en-faq.svg` | Desktop, English, `/faq`: nine questions with answers, then "What to prepare for the session" (`#prepare`) | AC-016, AC-017, AC-018, AC-031, AC-043 |
| 08 | `08-phone-en-faq-prepare.svg` | Phone, English, `/faq#prepare`: the page opened at the anchor | AC-017, AC-043 |
| 09 | `09-desktop-en-contact.svg` | Desktop, English, `/contact`: email link, phone and Instagram placeholders, service area, prints quote | AC-019, AC-020, AC-021, AC-043 |
| 10 | `10-phone-es-contact-filled.svg` | Phone, Spanish, `/es/contact`: state, settings with a sample phone and handle, shown as links | AC-020, AC-034, AC-043 |
| 11 | `11-desktop-en-policy-release.svg` | Desktop, English, `/policies/release`: policy list, version line, draft banner, signing blanks | AC-022, AC-024, AC-026, AC-027, AC-042, AC-043 |
| 12 | `12-phone-es-policy-privacy.svg` | Phone, Spanish, `/es/policies/privacy`: scrolling policy row, Spanish version line and banner, owner placeholders | AC-022, AC-023, AC-024, AC-026, AC-027, AC-034, AC-043 |
| 13 | `13-desktop-en-policy-reviewed.svg` | Desktop, English, `/policies/booking`: state, a sample file with `status: reviewed`; no banner | AC-024 |

Criteria with no screen, because nothing is seen on a page: AC-001 – AC-005 (readers and endpoints), AC-025 (the policy version function), AC-028 – AC-030, AC-032, AC-033 (content files, static build, renderer, messages, documents), AC-038, AC-039 (sitemap, robots), AC-041 (structured data test after deployment), AC-045 (Lighthouse). The page-level search details (title, description, canonical, JSON-LD) are noted on screen 01.

## Legend

- **Frame:** header, footer, page width 1180 px with 74 px margins at 1280 px (18 px on a phone) and the colours, exactly as the approved F-05 screens.
- **Colours (roles), from the F-02 prototype:** rust `#A4471F` = primary action, prices, eyebrows, current policy; bark `#2B2118` = text, the current policy chip on a phone; muted `#5E4D40` = intro and secondary text; cream `#FBF6EE` = page; white = cards; sand `#EFE3D2` = emphasis panels (the deposit, what to prepare, prints, the policy list's current item and the phone policy row), step numbers; forest `#2F4A3A` = links on light, the "Where we shoot" band (cream text on it); amber `#E8A33D` = the band's button (bark text) and the focus outline; warning `#7A4F00` on `#FFF3D6` = labelled placeholders (dashed border) and the draft banner (solid border).
- **Type:** Fraunces 600 for headings (56 px home headline, 48 px page titles on desktop, 34 px on a phone; 36 px section headings on desktop, 28 px on a phone; 22–26 px card titles; 40–48 px prices); Nunito for everything else (19 px intro, 17 px body, 15–16 px card meta, 13 px eyebrows in capitals with 1.6 px tracking).
- **Controls:** pill buttons 48 px high: primary rust with white text, secondary outlined bark; on a phone full width. Links are forest, bold, underlined. Focus: a 3 px amber outline 4 px off the control (screen 04).
- **Placeholders:** dashed amber box with the tag "Placeholder" ("Pendiente") or a chip with the text "Placeholder: …" ("Pendiente: …"), as in F-05. Signing blanks in the photo release: the blank's name in italics over a dashed underline.
- **Photos:** one row of equal height on desktop (each photo at its own proportions, 16 px gaps); rows of two on a phone (12 px gaps); 10 px radius.
- **Review notes:** blue (`#1D4ED8`) numbered markers, dashed lines and the notes box under each page; not part of the page.

## Open points for layout review

1. **Home headline.** The prototype's two-sentence headline ("Calm sessions. Fast photos. / Portraits of the dogs you love.") is kept at 56 px. In Spanish it needs five lines on a phone (screen 02). Options: (a) keep as drawn; (b) a shorter Spanish headline.
2. **Services on the home page.** Desktop cards show the description; the phone cards leave it out (name, price, minutes and photos only), so the home page stays short. Options: (a) keep as drawn; (b) the same card content on both.
3. **FAQ as open text, not an accordion.** Every answer is visible (AC-016 asks for no answer hidden behind script). Options: (a) keep as drawn; (b) native `<details>` per question, which still works without script but hides answers until opened (changes AC-016).
4. **Policy list on a phone** is a sideways scrolling row of chips, as in the F-02 prototype. Options: (a) keep as drawn; (b) a "Policies" select menu above the title.
5. **"What to prepare" items** (screen 07): the prototype had three tips (treats, toy, leash and water; a walk before; costumes optional); two are added from the session rules and the service lengths (tell us about fear or illness; plan for 20, 45 or 60 minutes). The owner may want to change them; they are a text file (`content/en/prepare.md`).

## Usability review

| Finding | Severity | Screen | What changed |
|---|---|---|---|
| The FAQ answer about printing said "Full text: gallery and download rules." as plain text, so the visitor had no way to reach the gallery rules from it (AC-018 asks for a link). | major | 07 | "gallery and download rules" is drawn as a link (forest, bold, underlined), like "session rules and safety" in the safety answer. |
| The policy chips on the phone overlapped: "Términos del sitio" ran under the current chip, and the clipped chip ran under "Términos del sitio", so the tap targets overlapped. | major | 12 | The chips sit in one row with 8 px gaps, scrolled so the current policy is fully in view and the one before it is cut at the left edge (the cue that the row scrolls). |
| The FAQ deposit answer said only "if we cancel, it's refunded in full", while the services page (AC-013) also refunds when the studio declines. Two answers to the same question. | minor | 07 | The answer reads "if we cancel or decline, it's refunded in full". |
| On the phone services page, "o escríbanos" in the prints box was plain text, while the desktop page links "get in touch" to the contact page (AC-013). | minor | 05 | "escríbanos" is drawn as a link to `/es/contact`; note 3 says so. |
| "How do I book?" names the booking form but did not link to it; the visitor had to find the button below the FAQ. | minor | 07 | "booking form" is a link to `/book` (a page of the same language, AC-031); note 3 lists it. |
| The FAQ review note 3 was garbled ("$20, 48 hours is literal policy, …") and did not list the restoring fee, which AC-018 names as a value field. | minor | 07 | Note 3 lists each value field (deposit, delivery days, gallery days, restoring fee, extra photo) and says the 48 hours stays literal. |
| On the Spanish contact page the heading "Escríbanos" was repeated as the intro's last word ("… o su galería? Escríbanos."). | minor | 10 | The intro ends "Contáctenos." |

Checked with no finding: every page's tasks (find a service and its price, book it, read the FAQ and jump to "What to prepare", contact the studio, read a policy and move between policies) have a screen and a visible way on; one primary action ("Book a session") per page, the same name on every page; "Book this session" carries the service in its accessible name; the empty states (no photos, launch placeholders, reviewed policy) are drawn; the release's choices are drawn as bullets, not as radio buttons, so the read-only policy does not look fillable; the owner's open points above are not overruled.

### Open points for the user

1. **Holiday mini can be booked when no holiday dates are published.** The services page gives every service a "Book this session" link (AC-011), and the home page lists the Holiday mini with "one of the published holiday dates", but the holiday offer and its dates come only with F-12. Until then a visitor can start booking a session that has no date to choose. Options: (a) keep as drawn and let the booking form (F-14) say that holiday dates are not published yet; (b) while no offer is given, the Holiday mini card shows "Dates announced soon" instead of the booking link (changes AC-011 and AC-008; F-12 turns the link on); (c) leave the Holiday mini out of the lists while there is no offer (changes AC-008 and AC-011).
2. **"See the work" and "Full portfolio" lead to a stub.** Both home page links go to `/portfolio`, which stays an F-05 stub until F-10. Options: (a) keep as drawn (the links are right once F-10 ships); (b) hide the two links until F-10 (changes AC-006 and AC-007).

## Visual review

Rendered in headless Chrome at 1280 px and 390 px. Nunito and Fraunces are not installed on the review machine and `index.html` does not load them, so the screens render in the fallbacks (Trebuchet MS, Georgia); text widths were checked in those.

| Finding | Severity | Screen | What changed |
|---|---|---|---|
| The third headline line "Retratos de los perros" ran past the right edge of the 390 px canvas. | blocker | 02 | The headline breaks into five lines ("Retratos de los / perros que usted / quiere."); the page below moves down 42 px. Open point 1 now says five lines. |
| The "Dónde trabajamos" text ran out of the contact card; its last line sat under "Reservar sesión". | blocker | 10 | The card is 64 px taller and holds all five lines; the button and everything below move down. |
| The last "What to prepare" item ("to say hello.") was drawn below the sand panel. | major | 07 | The panel is 40 px taller (32 px padding under the last line). |
| The heading "How may Wild Canine Studios use photos from this session? (choose one)" ran past the right content edge (1206). | major | 11 | The heading breaks before "(choose one)"; the text below moves down 28 px. |
| In the "Where we shoot" band, the heading "Vamos a donde usted esté" ran out of the band, the eyebrow the desktop band has was missing (an empty strip instead), and the band was drawn twice with different heights. | major | 02 | One band, with the eyebrow "DÓNDE TRABAJAMOS" (as on screen 01) and the heading on two lines; the band is 22 px taller. |
| Inline links, option labels and signing blanks were separate pieces placed by coordinates, so in the rendered font they left wide gaps inside the sentence (after "or" before "get in touch", after "Fill in the", between "Private." and its text) or a space before the full stop ("escríbanos ."). | major | 04, 05, 07, 11, 12 | Each sentence is one text line with the link or label as an inline span, so it flows in any font. The dashed underlines of the blanks (11) are placed from the rendered text. |
| The service descriptions ended 7 px above "Book this session". | minor | 04 | The cards are 20 px taller and the buttons sit 27 px under the text; the page below moves down 20 px. |
| The placeholder text sat near the top of its 60 px box. | minor | 03, 06 | The tag and text are centred in the box. |
| The page showed the sample phone and handle, while the footer of the same screen still showed "Pendiente" chips. | minor | 10 | The footer shows the two values as footer links; review note 3 says so. |
| In the Spanish phone footer, "ESCRÍBANOS" sat 27 px under the four-line service area, against 50 px between the other groups. | minor | 02, 05, 10, 12 | The contact and policy groups move down 23 px; the footer is 23 px taller. |
| The extras box titles were 21 px, a size used nowhere else. | minor | 05 | 22 px, as on screen 04. |
| The version line was 14 px, a size used nowhere else on a page. | minor | 12 | 15 px on two lines ("Versión v0.1 ·" / "Actualizada el …"). |
| The placeholder chips on the contact page used 14 px text; every other chip uses 13 px. | minor | 09 | 13 px. |
| The "POLICIES" eyebrow sat at x 74 while the policy links sit at x 80. | minor | 11, 13 | The eyebrow starts at x 80. |
| The last photo ended at x 1205, one pixel short of the content edge. | minor | 01 | The photo is 1 px wider and ends at 1206. |

Checked with no finding: the header, footer and page width match the F-05 frame on every screen; one primary rust button per page, pill buttons 48 px high, the focus ring on screen 04; colour roles follow the legend (rust actions and prices, forest links, amber placeholders and draft banner with text that says so); text contrast (bark and muted on cream, white and sand; cream on forest; bark on amber; warning brown on its tint).

### Open points for the user

1. **Fonts in the review page.** The screens name Nunito and Fraunces, but `index.html` does not load them, so reviewers see Trebuchet MS and Georgia, which are narrower; the real pages will set slightly wider text. Options: (a) keep as is (the layout keeps room for wider text); (b) load the two fonts in `index.html` from the repository's `@fontsource-variable` packages so the screens match the site.
2. **Empty right side on About and FAQ (desktop).** The 720 px (About) and 800 px (FAQ) reading columns leave the right third of the page empty. Options: (a) keep as drawn (comfortable line length, matches the prototype); (b) on About, a portfolio photo in the right column (adds content to AC-015's page; the photo would come from the portfolio reader).

## Decisions at approval (owner, 2026-12-04)

The owner approved the screens with Claude's recommendation on every open point: the Spanish headline stays at five lines on a phone; home service cards on a phone without the description; FAQ answers all visible (no accordion); the policy list on a phone is a sideways scrolling row; the five "What to prepare" items as drawn; the Holiday mini stays bookable (the F-14 form says when no holiday dates are published); "See the work" and "Full portfolio" stay; the review page keeps the fallback fonts; About and FAQ keep their reading columns with no added photo.
