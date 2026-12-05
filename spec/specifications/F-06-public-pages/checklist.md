# Manual Checklist — Public pages (F-06)

The `[device]` criteria of `stories.md`. Fill in each Result line with `PASS` or `FAIL` (and a note on a failure).

Local server for C1, C3 and C4: `(cd source && npm run dev -w @wcs/web)`, then http://localhost:3000. For C5 use the production build: `(cd source && npm run build -w @wcs/web && npx -w @wcs/web next start)`.

The eight policy ids: `booking`, `rules`, `release`, `liability`, `gallery`, `reviews`, `terms`, `privacy`.

---

## C1 — AC-034: Spanish texts are natural, use "usted" and match the English

Reader: the owner or a Spanish-speaking reader.

1. Open `/es` and `/` side by side.
2. Read the Spanish home page top to bottom: intro, "Cómo funciona" steps, "Dónde trabajamos".
3. Repeat for `/es/services` ↔ `/services`, `/es/about` ↔ `/about`, `/es/faq` ↔ `/faq` (including the "prepare" section at the end), `/es/contact` ↔ `/contact`.
4. Repeat for each of the eight policies: `/es/policies/<id>` ↔ `/policies/<id>`.
5. Note any sentence that sounds translated, uses "tú" instead of "usted", or says something different from the English (an amount, a period, a rule).

**Expected:** every Spanish page reads naturally, addresses the reader as "usted" throughout, and says the same as the English page (same amounts, periods, rules and links).

Result: PASS (2026-12-05)

---

## C2 — AC-041: Structured data, sitemap and robots on the live site

When: after the first deployment to the production domain.

1. Open https://search.google.com/test/rich-results (or https://validator.schema.org/) and test `https://wildcaninestudios.com/`.
2. Confirm a `LocalBusiness` item (or its photographer subtype) is detected with **0 errors**; note any warnings.
3. Repeat for `https://wildcaninestudios.com/es`.
4. Open `https://wildcaninestudios.com/sitemap.xml` in a browser: it loads and lists the pages in both languages with absolute addresses.
5. Open `https://wildcaninestudios.com/robots.txt`: it loads, disallows `/api/`, `/admin` and `/gallery`, and names the sitemap address.

**Expected:** both home pages pass the validator for `LocalBusiness` with no errors; `/sitemap.xml` and `/robots.txt` open on the live domain.

Result: NOT RUN — deferred by the user on 2026-12-05: deployment is not working yet. Run this check after the first production deployment.

---

## C3 — AC-043: Layout matches the approved screens at desktop and phone sizes

Screens: `spec/design/features/F-06-public-pages/` (open `index.html`).

1. In the browser's device tools, set the viewport to **1280 × 800**.
2. Open, in English and then Spanish: home (`/`, `/es`), services, about, FAQ, contact and `/policies/release` (`/es/policies/release`).
3. On each page: scroll the whole page; compare with the matching screen (01, 04, 06, 07, 09, 11).
4. Set the viewport to **390 × 844** and repeat step 2; compare with the phone screens (02, 05, 08, 10, 12).
5. On the phone size, check the height of the "Menu" button, the "Book a session" links, the "Book this session" buttons, and the policy list links (device tools' element box: at least 44 px high).

**Expected:** no horizontal scrollbar; no text overlapping or cut off; photos keep their proportions (not stretched or squashed); prices line up in the service cards; touch targets at least 44 px high on the phone; the layout matches the approved screens.

Result (1280 × 800, EN): PASS (2026-12-05)
Result (1280 × 800, ES): PASS (2026-12-05)
Result (390 × 844, EN): PASS (2026-12-05)
Result (390 × 844, ES): PASS (2026-12-05)

---

## C4 — AC-044: Keyboard-only use

1. Open `/` at 1280 × 800, click the address bar, then use only **Tab**, **Shift+Tab** and **Enter**.
2. Tab through the whole page: header, intro links, "Our work" link, service links, footer.
3. Repeat on `/services`, `/about`, `/faq`, `/contact` and `/policies/release` (including the policy list).
4. On `/services`, press Enter on one "Book this session" button and confirm it opens `/book?service=<id>`.
5. On `/faq`, confirm the "What to prepare" section is reachable and its links are focusable.
6. Repeat step 2 on `/es` once.

**Expected:** every link and button is reached in reading order (top to bottom, left to right); each shows a visible focus outline (amber); Enter follows the link; nothing traps focus.

Result: PASS (2026-12-05)

---

## C5 — AC-045: Lighthouse mobile scores

1. Start the production build (see the top of this file).
2. In Chrome, open `http://localhost:3000/` in a private window (no extensions).
3. DevTools → Lighthouse → Mode "Navigation", Device "Mobile", categories Performance, Accessibility, SEO → Analyze.
4. Record the three scores.
5. Repeat for `http://localhost:3000/services`.

**Expected:** at least 90 for Performance, Accessibility and SEO on both pages.

| Page | Performance | Accessibility | SEO |
|---|---|---|---|
| `/` | | | |
| `/services` | | | |

Result: PASS (2026-12-05)
