# Manual Checklist — Site frame and languages (F-05)

One entry per `[device]` criterion in `stories.md`. Record **Pass** or **Fail** (with a note) on each result line.

## Setup

1. Start the site: `(cd source && npm run dev -w @wcs/web)`, then open http://localhost:3000.
2. For the prototype comparisons, open `spec/design/features/F-02-brand-identity/prototype/index.html` (and `services.html`) in a second window.
3. Approved screens for reference: `spec/design/features/F-05-site-frame-and-languages/` (`index.html`, screens 01–10).
4. For set widths, use the browser's responsive design mode (Chrome DevTools: Toggle device toolbar).

---

## AC-005 — Desktop header at 1280 px

1. Set the window to 1280 px wide and open `/services`.
2. Check the header: logo on the left, navigation (Portfolio, Services, About, Reviews, FAQ, Contact) in the middle, the EN/ES switch and the rust, pill-shaped "Book a session" button on the right, all on one line.
3. Scroll down the page: the header stays at the top.
4. Open `/es/services` and repeat steps 2–3 ("Portafolio … Contacto", "Reservar sesión").
5. In both languages, check that no header text breaks over two lines, the navigation text is 16 px (DevTools: Computed font-size) and the link padding is the same.

**Expected:** matches screens 01 and 02; one line, sticky, no wrapped text, same 16 px navigation in both languages.

Result (EN): Pass  Result (ES): Pass  Notes: confirmed by the user 2026-12-04

## AC-009 — Desktop footer at 1280 px

1. At 1280 px, open `/services` and scroll to the bottom.
2. Check the footer: dark background; four columns (logo and message, service area, contact, policies).
3. Check that "Phone: Placeholder: to be added" and "Instagram: Placeholder: to be added" are readable on the dark background.
4. Open `/es/services` and repeat (columns "Dónde trabajamos", "Escríbanos", "Políticas"; "Pendiente: se añadirá").

**Expected:** matches screens 01 and 02; nothing overlaps or breaks awkwardly in either language.

Result (EN): Pass  Result (ES): Pass  Notes: confirmed by the user 2026-12-04

## AC-037 — Footer at the bottom of short pages

1. Set the viewport to 1280 × 800 and open `/about` (a stub page, shorter than the window).
2. Check the footer's bottom edge touches the bottom of the window, with no empty band under it, and there is no vertical scroll bar beyond the footer.
3. Open `/does-not-exist` (not-found page) and repeat step 2.
4. Open `/es/about` and `/es/does-not-exist` and repeat step 2.
5. Set the viewport to 390 × 844 and repeat steps 1–4 (if a page is taller than the window at this size, the footer must come right after the content instead, as in step 6).
6. Make the content taller than the window: at 1280 px wide, reduce the viewport height to 400 px and open `/about`. Scroll down: the footer comes right after the content and is not fixed over it.

**Expected:** on short pages the footer sits at the bottom of the window with no gap under it; when the content is taller than the window, the footer comes after it, in both languages and on both page types.

Result 1280 × 800 (EN/ES): Pass  Result 390 × 844 (EN/ES): Pass  Result long content: Pass  Notes: Pass

## AC-013 — Phone (390 × 844) and tablet (768 px)

1. Set the viewport to 390 × 844 and open `/services`.
2. Check there is no horizontal scrolling (drag sideways; the page does not move).
3. Header on one line: logo, EN/ES switch, "Menu" button. In DevTools, each control is at least 44 px high.
4. Tap "Menu": the links are listed one under another, each row at least 44 px high, with "Book a session" below them.
5. Close the menu, scroll to the footer: its columns are stacked in one column; text is readable without zooming.
6. Repeat steps 1–5 on `/es/services` ("Menú", "Cerrar").
7. Repeat steps 1–6 at 768 px wide (use `/faq` and `/es/faq`).

**Expected:** matches screens 05, 06, 07 and 08; no sideways scroll, targets at least 44 px, stacked footer.

Result phone (EN/ES): Pass  Result tablet (EN/ES): Pass  Notes: Pass

## AC-014 — Compact desktop, 1024 px to 1279 px

1. Set the window to 1024 px wide and open `/policies/privacy`.
2. Check the header: the mark alone (no "Wild Canine Studios" words), navigation at 15 px, switch and "Book a session" on one line; no "Menu" button.
3. Check the footer shows four columns.
4. Widen slowly to 1279 px and watch for overlap or clipped text.
5. Repeat on `/es/policies/privacy`.

**Expected:** matches screen 04; no overlap or clipping in either language across 1024–1279 px.

Result (EN): Pass  Result (ES): Pass  Notes: confirmed by the user 2026-12-04

## AC-015 — Keyboard only

1. At 1280 px, open `/` and click the address bar, then press Tab repeatedly.
2. Order: "Skip to content" → logo → Portfolio … Contact → language switch (ES) → "Book a session" → footer email → policy links.
3. On each stop, check a visible focus outline.
4. Press Enter on "Skip to content": focus moves to the main content.
5. Press Enter on a navigation link and on "ES": each one opens its page.
6. At 390 px, on `/services`, Tab: logo → switch → "Menu" button; press Enter to open the menu, Tab through its links, press Escape: the menu closes and focus returns to the button.

**Expected:** every control is reached in a logical order, works with Enter, and shows a visible focus outline (screens 03 and 06).

Result desktop: Pass  Result phone: Pass  Notes: Pass

## AC-023 — Language switch in a real browser

1. On a desktop browser, open `/`, click "ES": `/es` opens in Spanish (header, footer and tab title translated). Press the browser's Back button: `/` in English.
2. Open `/services`, click "ES": `/es/services` ("Servicios — Wild Canine Studios" in the tab). Back: `/services`.
3. Open `/policies/privacy`, click "ES": `/es/policies/privacy` ("Política de privacidad"). Back: English page.
4. From a Spanish page, click "EN" and check the English page opens.
5. Repeat steps 1–4 on a real phone (or the deployed site on a phone) using the menu.

**Expected:** each switch shows the same page in the other language with the header, footer and title translated; Back returns to the previous language.

Result desktop: Pass  Result phone: Pass  Notes: Pass

## AC-031 — Spanish texts reviewed

1. Read the Spanish frame and stubs: `/es`, `/es/services`, `/es/book`, `/es/policies/privacy`, the opened menu, and `/es/does-not-exist` (not-found page). The full text list is `source/apps/web/messages/es.json`.
2. Check the texts are natural, use "usted" throughout (for example "escríbanos", "abrió"), and say the same as `messages/en.json`.

**Expected:** a Spanish reader (the owner) confirms the texts; note any wording to change.

Result: Pass  Reviewer: Pass  Notes: Pass

## AC-036 — Side by side with the prototype

1. At 1280 px, place `/services` next to the prototype's `services.html`.
2. Compare the header and footer: colours, fonts (Fraunces headings, Nunito text), logo, spacing, button shapes.
3. Repeat at 390 px wide.

**Expected:** the header and footer look the same as the approved prototype at both widths (the menu breakpoint differs by design: below 1024 px instead of 760 px).

Result 1280 px: Pass  Result 390 px: Pass  Notes: Pass
