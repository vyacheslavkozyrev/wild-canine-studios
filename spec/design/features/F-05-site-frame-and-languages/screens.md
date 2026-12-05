# Screens — Site frame and languages (F-05)

Stories: `spec/specifications/F-05-site-frame-and-languages/stories.md`. The frame follows the approved F-02 prototype (`spec/design/features/F-02-brand-identity/prototype/`): colours, type, logo, sticky header, dark footer. All screens on one page: `index.html`.

Desktop screens are 1280 px wide (screen 04: 1024 px), phone screens 390 px, the tablet screen 768 px (architecture §5 "Screens"). Each is drawn full-page, so its height is the page's height. Blue numbered markers and blue dashed boxes are review notes, not part of the page.

## Screens

| # | File | Screen and state | Criteria shown |
|---|---|---|---|
| 01 | `01-desktop-en-services.svg` | Desktop, English, `/services`: header with Services current, stub body, four-column footer | AC-001, AC-002, AC-003, AC-005, AC-006, AC-007, AC-008, AC-009, AC-019, AC-020, AC-024, AC-026, AC-032, AC-033, AC-036 |
| 02 | `02-desktop-es-services.svg` | Desktop, Spanish, `/es/services`: the same page in Spanish, ES current | AC-001, AC-002, AC-005, AC-006, AC-009, AC-016, AC-019, AC-020, AC-021, AC-024, AC-027, AC-029, AC-030, AC-031 |
| 03 | `03-desktop-en-home-keyboard.svg` | Desktop, English, `/`: home stub, no link current, "Skip to content" focused, keyboard order | AC-003, AC-004, AC-015, AC-024, AC-034, AC-035 |
| 04 | `04-desktop-1024-en-privacy.svg` | Desktop 1024 px, English, `/policies/privacy`: compact header (mark only), policy stub, footer in four narrow columns | AC-003, AC-007, AC-014, AC-024 |
| 05 | `05-phone-en-services-menu-closed.svg` | Phone, English, `/services`: logo, language switch and "Menu" button, stub in one column, footer starting | AC-010, AC-012, AC-013, AC-019, AC-020 |
| 06 | `06-phone-es-services-menu-open.svg` | Phone, Spanish, `/es/services`: menu open, "Cerrar", links stacked, "Reservar sesión", language switch in the header, page dimmed | AC-010, AC-011, AC-013, AC-019, AC-020, AC-031 |
| 07 | `07-phone-en-footer.svg` | Phone, English: the footer stacked in one column | AC-006, AC-007, AC-013 |
| 08 | `08-tablet-es-faq.svg` | Tablet 768 px, Spanish, `/es/faq`: phone header with "Menú", stub, footer in one column | AC-013, AC-016, AC-023 |
| 09 | `09-desktop-es-not-found.svg` | Desktop, Spanish, `/es/no-existe`: 404 page inside the frame, "Volver al inicio" | AC-022 |
| 10 | `10-phone-en-book.svg` | Phone, English, `/book`: booking stub with the line "Until booking opens, write to info@wildcaninestudios.com" | AC-024, AC-026 |

Criteria with no screen, because nothing is seen: AC-017 (no detection or cookie), AC-018 (`/en` redirect), AC-025 (every link answers 200), AC-028 (same keys in both message files). AC-023 (switching in a real browser) is checked on screens 01, 02 and 08; AC-012 (links in the server HTML) is noted on screen 05.

## Legend

- **Colours (roles), from the F-02 prototype:** rust `#A4471F` = primary action and current page; bark `#2B2118` = text, current language, footer background; cream `#FBF6EE` = page; sand `#EFE3D2` = current link background; amber `#E8A33D` = footer headings and links (on dark), focus outline; amber-light `#F2C477` = placeholders on dark; forest `#2F4A3A` = links on light (the other language in the switch); warning `#7A4F00` on `#FFF3D6` = labelled placeholder.
- **Type:** Fraunces 600 for the logo and headings (48 px page title desktop, 36–40 px phone and tablet); Nunito for everything else (16 px navigation in both languages, 17 px body, 15 px footer and buttons, 13 px language switch, tags and the text of the menu button).
- **Controls:** "Book a session" is a rust pill, 48 px high; the menu button is an outlined pill, 64 × 44 px (a touch target), the same size for "Menu", "Menú" and "Cerrar", so the language switch keeps its place when the menu opens; desktop navigation links have 10 px side padding and 4 px between links (the F-02 `.nav` gap), and the current link's sand background is that padded box; the language switch is a pill with two choices, the current one filled dark (30 px high in the desktop header; 88 × 44 px, 44 × 44 per choice, in the phone and tablet header, beside the menu button); a labelled placeholder is a dashed amber box with the tag "Placeholder" ("Pendiente").
- **Header:** 76 px high on desktop and 64 px on a phone (72 px on a tablet), sticky; page width 1180 px with 24 px margins (18 px on a phone; 24 px on a tablet). Header, body and footer share the same left and right edges.
- **Footer grid (from 1024 px):** four columns `1.2fr 1fr 1.1fr 1fr` with a 32 px gap (the F-02 prototype); at 1280 px they start at x = 74, 395, 668 and 965, at 1024 px at x = 24, 302, 538 and 795. Below 1024 px one column. In the contact column the Phone and Instagram placeholders are 170 px wide and start at the same x, beside their labels (under them at 1024 px).
- **Review notes:** blue (`#1D4ED8`) numbered markers and dashed boxes; not part of the page.

## Decisions at approval (owner, 2026-12-04)

The owner approved the screens with Claude's recommendations; the stories were amended to match (`progress.md`, Amendments).

1. **Navigation at 16 px in both languages** with one link padding (10 px), so the English and Spanish headers look the same; the Spanish button reads "Reservar sesión". Compact header from 1024 to 1279 px: the mark alone and 15 px navigation (AC-005, AC-014).
2. **Menu button below 1024 px** (was 760 px): the full navigation does not fit below 1024 px, and the tablet (768 px) uses the phone header. Footer in four columns from 1024 px, one column below (AC-010, AC-013, AC-014).
3. **Language switch in the phone and tablet header**, beside the menu button, not inside the menu (AC-010, AC-013).
4. **A tap on the dimmed page closes the menu**, like Escape, and returns focus to the menu button (AC-011).
5. **The booking stub has one extra line**, "Until booking opens, write to info@wildcaninestudios.com" ("Mientras tanto, escríbanos a info@wildcaninestudios.com"), the address as a `mailto:` link (AC-024; screen 10).
6. **Wording kept as drawn:** Spanish navigation "Acerca de" and "Preguntas" (page title "Preguntas frecuentes"); footer headings "Dónde trabajamos", "Escríbanos", "Políticas"; message "Trato tranquilo para su perro y entrega rápida."; stub text "Coming soon: this page is being written." / "Próximamente: estamos preparando esta página."
7. **Footer** keeps only the message and the service area statement from `core`; the prototype's "Parks, forest preserves…" and "Photos by Timofey" are left out.

The open points raised by the usability and visual reviews below are resolved by decisions 1, 3, 4 and 5.

## Usability review

| Finding | Severity | Screen | What changed |
|---|---|---|---|
| The language switch on the not-found page led to the same address in the other language, which is always another not-found page (D2): a dead end after an error. | major | 09 | On a not-found page the switch leads to the home page of the other language (`/es/no-existe` → EN → `/`); note 3 and the description say so. AC-020 covers the pages of the D1 list only, so no criterion changes. |
| The "Menu" / "Cerrar" / "Menú" button was 34 px high, below the 44 px touch target AC-013 sets for the menu. | major | 05, 06, 08 | Button 44 px high (same width and position, centred in the header); legend updated. |
| Inside the open phone menu the language switch was 30 px high (36 × 30 per choice), below the 44 px touch target of AC-013. | major | 06 | Switch in the menu 104 × 44 px, each choice 52 × 44 px; legend updated. The desktop switch keeps 30 px. |
| In the English desktop footer the Phone placeholder sat beside its label but the Instagram placeholder dropped under it, so the two contact lines read differently (the Spanish footer has both beside their labels). | minor | 01, 03 | Instagram placeholder moved beside its label, like Phone; it ends 19 px before the policies column. |

### Open points for the user

1. **Language switch and "Book a session" are hidden behind the menu on phones and tablets.** A Spanish-speaking visitor who lands on an English page must first open a button labelled "Menu" to find "ES", and the main action of the site needs two taps. AC-010 and AC-013 place both inside the menu and keep the header to the logo and the menu button, so the screens follow them. Options: (a) keep as drawn; (b) show the EN/ES switch in the phone header next to the menu button (amend AC-010 and AC-013; the header still fits at 390 px with the mark and the name); (c) also add a short "Book" button to the phone header (amend AC-010 and AC-013; at 390 px the name next to the mark would have to go).
2. **The booking stub is a dead end for someone ready to book.** "Book a session" is the main action on every page, but until F-14 it opens a "Coming soon" page with nothing to do. Options: (a) keep the stub as AC-024 says (the footer email is on the same page); (b) add one line to the booking stub only, "Until booking opens, write to info@wildcaninestudios.com", with the address as a `mailto:` link (amend AC-024; it uses only the frame's texts, so AC-026 holds).
3. **Tapping outside the open menu.** Screen 06 dims the page under the open menu, which invites a tap to close it, but AC-011 only names Escape and following a link. Options: (a) a tap on the dimmed page closes the menu (add it to AC-011); (b) no dimming: the menu pushes the page down and only the "Cerrar" button closes it.

## Visual review

Rendered every screen with headless Chrome (fonts fall back to Trebuchet MS and Georgia, as Nunito and Fraunces are not installed) and checked the coordinates against the legend and the F-02 footer grid.

| Finding | Severity | Screen | What changed |
|---|---|---|---|
| At 1024 px the Phone and Instagram labels were drawn on top of their placeholders (the "Instagram:" label sat inside the first placeholder). | blocker | 04 | Each placeholder sits 8 px under its label: Phone label, placeholder, Instagram label, placeholder, evenly spaced; placeholders 170 px wide inside the 225 px contact column. |
| The English Instagram placeholder ran 13 px past the contact column (ends at x = 946, the column ends at 933), into the gutter before the policies column. | major | 01, 03 | Placeholders 170 px wide (the text needs about 160), so they end at x = 924, inside the column. |
| On the tablet the body used 24 px margins but the header (logo, "Menú") and the footer used 18 px, so the left edges did not line up. | major | 08 | Logo, footer contents and placeholders moved to x = 24; the "Menú" button ends 24 px from the right edge. Legend says it. |
| The Phone and Instagram placeholders started at different x in every footer (each hugged its own label), so the contact lines looked ragged. | minor | 01, 02, 03, 07, 08, 09 | Both placeholders start at the same x (754 on desktop, 104 on a phone, 110 on the tablet), 170 px wide in both languages. |
| The gaps between the desktop navigation links were uneven (about 43 px between Portfolio and Services, 29 px between FAQ and Contact; the same pattern in Spanish and at 1024 px), which does not match a uniform link padding. | minor | 01, 02, 03, 04, 09 | Links re-spaced with equal gaps between the first and last link, which keep their positions; the "Services"/"Servicios" highlight and the note markers moved with them. |
| On the phone the stub placeholder stopped short of the right margin (ends at x = 357 in English and 323 in Spanish, the content ends at 372) while the notes box below used the full width. | minor | 05, 06 | Placeholder 354 px wide, the full content width. |
| The phone menu button ended at x = 371, 1 px off the 18 px margin. | minor | 05, 06 | Button moved 1 px right; ends at 372. In 06 the note marker moved left so it no longer touches the button. |
| Screen 05 kept the whole footer (contact lines and the eight policy links, y = 861 to 1287) drawn outside its 844 px canvas. | minor | 05 | Elements outside the canvas removed; the screen still shows the footer starting, as described. Screen 07 shows the full footer. |
| The menu button text is 13 px, while the legend gave 15 px for buttons. | minor | legend | Legend lists 13 px for the menu button text (15 px would not fit "Cerrar" in the 44 px pill without widening it). |

### Open points for the user

1. **Navigation spacing in Spanish versus English (layout open point 1).** After the re-spacing the gap between links is about 30 px in Spanish and 33 px in English at 1280 px, so the two headers look slightly different. Options: (a) keep the language-specific padding as drawn; (b) 16 px navigation text in both languages with one padding, so both headers look the same. No screen changed for this; it waits on the layout open point.

## Usability re-review (after approval, 2026-12-04)

Scope: the changes from "Decisions at approval" on screens 01, 02, 03, 05, 06, 08, 09 and 10, checked against the amended AC-005, AC-010, AC-011, AC-013, AC-014 and AC-024. The owner's decisions were not reopened.

| Finding | Severity | Screen | What changed |
|---|---|---|---|
| With the language switch now in the phone header, nothing said where keyboard focus goes on a phone or tablet: the desktop order (navigation → EN/ES → Book) puts the navigation before the switch, so one markup order could send Tab from "Cerrar" out of the open menu (AC-015). | major | 06 | Note 4 and the description give the order: logo → EN/ES → "Cerrar" → the menu links → "Reservar sesión" → page; Tab from "Cerrar" goes into the open menu. Notes box moved up to fit. |
| The note markers on the booking stub read 2 then 1 from top to bottom, and marker 1 (on the email line) pointed at a note about the whole page. | minor | 10 | Notes reordered to match the page: 1 heading and placeholder (nothing invented), 2 the email line, 3 the document title; markers 1 on the heading and 2 on the email line. |

Checked with no finding: 16 px navigation fits on one line in both languages with "Reservar sesión" (01, 02, 03, 09); the phone and tablet header fits the logo, the 88 × 44 switch and the 44 px menu button, and the switch keeps the current page (05, 06, 08); the shortened menu ends with "Reservar sesión" and the dimmed page closes it with focus back on the button (06); the booking stub's email line is a `mailto:` link under the placeholder, with the Spanish text noted (10); the not-found switch still leads to the other home page (09).

### Open points for the user

None.

## Visual re-review (after approval, 2026-12-04)

Scope: screens 01, 02, 03, 05, 06, 08, 09 and 10 after the owner's decisions. The decisions were not reopened. Rendered with headless Chrome (Nunito and Fraunces are not installed, so Trebuchet MS and Georgia stand in). Link widths were measured in the browser.

| Finding | Severity | Screen | What changed |
|---|---|---|---|
| The phone and tablet menu button was 56 px wide closed ("Menu", "Menú") and 70 px open ("Cerrar"), so the language switch moved 14 px left when the menu opened. The logo-to-switch gap also dropped to 9 px. | major | 05, 06, 08, 10 | The button is 64 × 44 px in every state ("Cerrar" plus 12 px padding), ending at the right margin. The switch sits at the same x in every state (212 on a phone, 584 on the tablet), with 8 px before the button and about 15 px after the logo. Note marker 1 moved with the switch. The legend says it. |
| The notes on the booking stub used the serif heading font (Fraunces) for the text and numbers. Every other notes box uses Nunito. | major | 10 | Notes set in Nunito, like every other screen. |
| The 16 px desktop navigation did not have an even 10 px padding. The gaps between link texts ran from 38 px down to 23 px in English and from 41 px down to 30 px in Spanish. The "Services"/"Servicios" highlight was 15 to 17 px wider than its text on each side. | minor | 01, 02, 03, 09 | Links laid out from measured widths: 10 px side padding and 4 px between links, so 24 px between texts. The last link ends 24 px before the language switch. The highlight is the padded box (EN x = 551, 82 wide; ES x = 456, 88 wide). Note marker 2 moved with it. |
| The email link on the booking stub was bold (700) inside a 400-weight sentence. No other link in the frame is bold. | minor | 10 | Link at weight 400, still forest and underlined. |
| Footer text sat below the 844 px canvas: "miles), at no travel fee." and "Say hello" on 05, and the service-area lines and "Say hello" on 10. That repeats a finding from the first visual review. | minor | 05, 10 | Elements below the canvas removed, and the footer band now ends at the canvas edge. Both screens still show the footer starting. Screen 07 shows the full footer. |

Checked with no finding: "Reservar sesión" fits its 172 px pill, and the header fits on one line at 1280 px in both languages (02, 09). The switch-to-button gap is 24 px on desktop in both languages. The open menu keeps one 52 px rhythm and 18 px margins (06). The booking stub's email line lines up with the content edge and uses the link colour for light backgrounds (10). The tablet header, body and footer share the 24 px edges (08). All eight files pass `xmllint --noout`.

### Open points for the user

None.
