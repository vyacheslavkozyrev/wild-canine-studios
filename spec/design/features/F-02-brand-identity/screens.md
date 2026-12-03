# Screens — Brand identity and clickable prototype (F-02)

Revision 2 (2026-12-02), after the photographer's brainstorm and the owner's answers; covers `stories.md` AC-001 – AC-038.

The screens of F-02 are a **clickable HTML prototype** (features.md F-02), not SVG wireframes. Open `prototype/index.html` in a browser (no server, no build). `prototype/map.html` lists every page and state. The brand reference for every later feature is `prototype/brand.html` and the tokens at the top of `prototype/assets/styles.css`.

Sample content: the photographer's 28 photos (web copies in `prototype/photos/`, each with a description for screen readers), a sample client gallery ("Maple, Juniper & Snow", Holiday mini, password `MAPLE-2026`), a sample approved booking ("Biscuit", Gotcha Day), the sample holiday slots of December 5–6 and 12–13, 2026, and the sample referral code `PAWS-GROOM`. The policy pages show the draft texts of `spec/documents/policies.md`, built into `prototype/assets/policies.js` by `build-policies.py` (re-run it when the texts change). No back end: the order state lives in the browser's session storage. Fonts load from Google Fonts; without a network the fallbacks (Georgia, Trebuchet MS) are used.

## Pages and states

| # | Page / state | File | Criteria shown |
|---|---|---|---|
| 1 | Brand: logo, mark, palette, contrast table, type, watermark, interface elements (incl. radio choice and placeholder) | `brand.html` | AC-001 – AC-007 |
| 2 | Home: headline with the message, holiday offer, best photos, services, how it works, service area | `index.html` | AC-008 – AC-010, AC-037 |
| 3 | Portfolio with filters; larger view with next, previous, close | `portfolio.html`, `portfolio.html?f=dogs` | AC-011 |
| 4 | Portfolio: a filter with no real photos yet (labelled empty state) | `portfolio.html?f=people` (also `holiday`, `gotcha`) | AC-011, AC-038 |
| 5 | Services and prices, extras, referral discount, prints, deposit, delivery, holiday offer | `services.html` | AC-012 |
| 6 | About Timofey (story is a placeholder) | `about.html` | AC-013, AC-038 |
| 7 | FAQ | `faq.html` | AC-013 |
| 8 | Contact, prints quote | `contact.html` | AC-014 |
| 9 | Language switch: Spanish "coming soon" message (every page) | header | AC-015 |
| 10 | Reviews: empty state, no sample reviews, how reviews work | `reviews.html` | AC-016, AC-038 |
| 11 | Review form (invited client); review sent | `review.html`, `review.html?demo=sent` | AC-016 |
| 12 | Policy pages, marked as drafts with version | `policy.html?p=booking` (`rules`, `liability`, `release`, `gallery`, `reviews`, `terms`, `privacy`) | AC-017 |
| 13 | Booking form: empty; holiday slots; preferred dates; second pet; other adults; child; partner sharing; referral code accepted | `request.html`, `request.html?service=holiday`, `request.html?service=standard` | AC-018 – AC-020 |
| 14 | Booking form: errors next to fields and summary at the top (unknown referral code, no release choice, rules not accepted, no signature) | `request.html?demo=errors` | AC-021 |
| 15 | Request sent, next steps | `request-sent.html` | AC-022 |
| 16 | Another adult signs their release; signed | `sign-release.html`, `sign-release.html?demo=signed` | AC-023 |
| 17 | Booking approved (from the approval email), release shown | `booking-approved.html` | AC-024 |
| 18 | Payment placeholder: deposit; balance | `payment.html?for=deposit`, `payment.html?for=balance` | AC-024, AC-030 |
| 19 | Booking confirmed | `booking-confirmed.html` | AC-024 |
| 20 | Gallery password; wrong password; empty password | `gallery-password.html`, `gallery-password.html?demo=wrong` | AC-025 |
| 21 | Gallery: nothing chosen (pay disabled with reason); close date and back-up advice | `gallery.html?demo=fresh` | AC-026, AC-027, AC-029 |
| 22 | Gallery: service full, extra photo offered (no upgrade) | `gallery.html?demo=limit` | AC-028 |
| 23 | Gallery: referral discount and extras in the summary; choosing from the larger view | `gallery.html?demo=referral` | AC-027, AC-029 |
| 24 | Download: photos without the watermark, download all, close date, back up, gallery rules, review invitation | `download.html` | AC-030, AC-031 |
| 25 | Gallery closed: restoring for $20, not guaranteed | `gallery-closed.html` | AC-032 |
| 26 | All screens (start page); prototype note on every page | `map.html`, every page | AC-035, AC-037 |
| — | Desktop 1280 px and phone 390 px for every page; keyboard-only forms (skip link, visible focus) | all | AC-034 |
| — | Static files, links resolve, web photos only | folder | AC-033, AC-036 |
| — | Nothing invented; placeholders labelled; photo descriptions | all | AC-038 |

## Legend

- **Colours (roles):** rust = primary action and brand; forest = links, info and the green band; amber = accent and decoration (text only on dark); bark = text and dark surfaces; cream = page; sand = soft panels; red, green, brown-amber = error, success, warning. Full palette and contrast on `brand.html`.
- **Controls:** pill buttons 48 px high (primary rust, secondary outlined, text buttons); fields 48 px, radius 8; disabled buttons sand with the reason under them; selected photos have a rust frame **and** a "Chosen ✓" label; the larger view has the same Choose / Chosen button; once the service's photos are all chosen, one more is offered as a $10 extra (no upgrade). Dialogs and the larger view keep keyboard focus inside and return it to the photo on close.
- **Layout:** sticky header (logo, navigation, language switch, "Book a session"); page width 1180 px; sections 72 px apart; dark footer with the message, service area, email, phone and Instagram (placeholders) and links to the policy pages. Phone (≤ 760 px): menu button, one column, two-column photo grids, a fixed pay bar in the gallery (with nothing chosen it shows the reason instead of the amount).
- **Watermark:** mark and name, white, centred, 62% of the width at 62% opacity, plus a diagonal repeat at 32%. In the prototype it is drawn over the photo; in the real site the preview job burns it into the preview file (architecture §2).

- **Placeholders:** content the owner still supplies is a dashed amber box labelled "Placeholder" (warning colours); blanks filled in at signing are a dashed underline in italics.

## Open points for layout review

1. **Reply time:** "Timofey replies within 2 days" on the request-sent page is a proposal.
2. **Holiday slot times** (six 20-minute slots from 10:00 AM on each date) are samples; the photographer sets the real ones (F-11).
3. **Concerns field is required** (write "None" if there are none), so the safety disclosure is never skipped; it could be optional instead.
4. **Signature check:** the prototype asks for at least two words (first and last name); it does not compare the signature with the name given above.
5. **Child in the photos, signer not the guardian:** the form cannot be sent unless the signer confirms being the child's parent or legal guardian, so a client bringing someone else's child is stuck (AC-020; policies "A parent or guardian signs for a child"). Options: (a) keep it, and add a line under the checkbox: "If you're not the parent or guardian, ask them to send the request"; (b) let the client name the guardian under "Other adults", and the guardian confirms guardianship on their own signing page (changes AC-020 and AC-023).

## Usability review

Revision 2, usability agent (2026-12-02). Checked every page of the client path, the booking form (including `?demo=errors`), the release page, the review form, the portfolio filters and the gallery states with the keyboard; nothing invented was found (idea decision 35).

| # | Finding | Severity | Screen | What changed |
|---|---|---|---|---|
| 1 | Holiday slots were announced by time only ("10:00 AM"), the same on all four dates, so a screen-reader user could not tell which day a slot was on. | major | 13 `request.html?service=holiday` | Each slot's accessible name now starts with its day ("Sat, Dec 5, 10:00 AM"). |
| 2 | The error-summary link "Choose a free holiday slot" landed after the slots, so Tab went on to the location field. | major | 14 `request.html?demo=errors` | The link target sits before the slots; Tab goes to the first free slot. |
| 3 | The larger photo view and the extra-photo dialog let Tab leave them into the page behind and dropped focus on close. | major | 2, 3, 21–23 (home, portfolio, gallery) | Focus stays inside while open and returns to the photo or button that opened it. |
| 4 | The error summary listed the referral code before name, email and phone, unlike the form. | minor | 14 | Summary order follows the form. |
| 5 | An unknown referral code was reported only on send. | minor | 13 | The error shows when leaving the field and clears when the code is fixed. |
| 6 | The phone error did not say what a valid number looks like. | minor | 14 | "Enter a phone number with area code, like 847-555-0123." |
| 7 | The three time selects were all named "Time" for screen readers. | minor | 13 | Named "Time for date 1/2/3" (visible label unchanged). |
| 8 | Taken slots said "taken" without the reason (AC-018). | minor | 13 | Help text: slots marked "taken" are already booked by another client. |
| 9 | The signature field let the browser autofill the name, so the form could be signed without typing. | minor | 13, 16 | Autofill is off on the signature field. |
| 10 | "Remove" for an adult vs "Remove this pet" for a pet. | minor | 13 | "Remove this adult". |
| 11 | The dialog's "Not now" did not say what happens to the photo. | minor | 22 `gallery.html?demo=limit` | "Don't add this photo". |
| 12 | Nothing said that the service was full before the dialog appeared. | minor | 21–23 | Summary hint: "All 5 included photos chosen. More can be added as extras, $10 each." |
| 13 | Every gallery "Choose" button and every download button had the same accessible name. | minor | 21–24 | Named per photo for screen readers ("Choose preview 3", "Download photo 3"). |
| 14 | An empty portfolio filter was a dead end, and its heading read "No Pets with People photos yet". | minor | 4 `portfolio.html?f=people` | Heading quotes the filter name; a "Show all photos" button returns to All. |
| 15 | The legend still described the Full gallery upgrade, removed in revision 2. | minor | Legend | Replaced with the extra-photo rule and the focus behaviour. |

Open points for the owner: see "Open points for layout review" item 5 (child in the photos when the signer is not the guardian).


## Visual review

Revision 2, visual agent (2026-12-02). Rendered with headless Chrome at 1280 px and at 390 px (in an iframe): home, services, portfolio (`?f=people`), booking form (`?demo=errors`, `?service=holiday`), review form, reviews, policy pages (`?p=privacy`, `?p=release`), gallery (`?demo=referral`), download, gallery closed, contact, brand; changed screens rendered again after the fixes.

| # | Finding | Severity | Screen | What changed |
|---|---|---|---|---|
| 1 | Checkbox labels were flex rows, so every link and the asterisk became a separate item with a 12 px gap ("I accept the  session rules  , the …"); multi-line labels centred the box on the middle line. | major | 13, 14, 16, 11 (request, sign-release, review), brand | Label text wrapped in one `<span>`; checkboxes align with the first line; one size (15 px, 700) everywhere, incl. the brand sample. |
| 2 | The "Chosen ✓" badge overlapped the title "Holiday mini · $100" in the three-column service choice. | major | 13 `request.html?service=holiday` | Badge moved to the bottom right of every choice card, with space reserved for it. |
| 3 | In the download notice the close date was a block, breaking the sentence over three lines with a stray full stop. | major | 24 `download.html` | Only the notice title is a block; other bold text stays inline. |
| 4 | Service and release choice cards inside a form field took the bold 15 px label style (subtitles bold), unlike the brand sample. | minor | 13, 14, 16 | Choice cards keep body weight; subtitles regular. |
| 5 | Question legends ("How may we use photos…", "Your rating", the two disclosure questions) were 22 px headings, the same size as section headings, while sibling fields used 15 px labels. | minor | 11, 13, 16 | Field legends use the label style. |
| 6 | "+ Add an adult" stretched across the field with centred text; "+ Add another pet" sat 12 px right of the field edge. | minor | 13 | Both add buttons start at the field's left edge. |
| 7 | Taken holiday slots struck through "· taken" too, making the reason hard to read. | minor | 13 `?service=holiday` | Only the time is struck through. |
| 8 | Empty rating stars were line colour on white (1.46:1), barely visible. | minor | 11 `review.html` | Empty stars are outlined in bark-soft (8.04:1); chosen stars filled rust. |
| 9 | Footer: the Instagram placeholder chip broke over two lines at 1280 px. | minor | all pages (footer) | Chips don't wrap; the contact column is a little wider. |
| 10 | Contact list: "Phone" and "Instagram" sat on the last line of their two-line placeholder chips. | minor | 8 `contact.html` | Labels align with the first line of the chip. |
| 11 | Gallery summary: "Referral discount (10%)" wrapped beside "2 × $10 = $20". | minor | 23 `gallery.html?demo=referral` | Summary column 360 px, padding 24 px, labels on one line. |
| 12 | Phone pay bar: "Pay and download" wrapped to two lines inside the pill. | minor | 21–23 (phone) | The button keeps one line; the order text wraps instead. |
| 13 | Portfolio empty state: the "Show all photos" button touched the placeholder chip (8 px). | minor | 4 `portfolio.html?f=people` | 16 px above the button. |
| 14 | Home green band: on the phone the "Book a session" button sat at the right under left-aligned text. | minor | 2 `index.html` (phone) | Right-aligned on desktop only. |
| 15 | Policy pages on the phone: the current policy was off-screen in the scrolling row (e.g. Photo release, Privacy policy). | minor | 12 `policy.html` (phone) | The row scrolls to the current policy on load. |
| 16 | Services page: the holiday band's "All services" link pointed to the page itself. | minor | 5 `services.html` | Link removed on the services page (kept on home). |
| 17 | Contrast table missed new pairs: amber-light on bark (footer placeholders), success on paper (code accepted), error on cream (errors in inset boxes); the placeholder, signing blank, chosen slot, selected filter, taken slot and star uses were not named. | minor | 1 `brand.html` | Three rows added (9.70:1, 6.38:1, 6.11:1, all pass); "Used for" names the new uses. All text pairs are ≥ 4.5:1, except disabled controls (exempt). |

No owner decision is needed for these changes; the open points above are unchanged.
