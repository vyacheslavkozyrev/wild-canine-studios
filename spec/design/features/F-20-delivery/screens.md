## Screens — Delivery (F-20)

Stories: `spec/specifications/F-20-delivery/stories.md`. Client screens are the gallery `/gallery/<token>` (`/es/gallery/<token>`) after the password, extending the F-18/F-19 page in the F-05 public frame: desktop 1280 px (01–06), phone 390 px (07). Screen 08 is the delivery email. Screens 09–11 are the admin booking page `/admin/bookings/<id>/photos` (English only, decision 31). Wireframes: layout, content and states; colours, fonts and wording are placeholders.

## Screens

| # | File | Screen and state | Criteria shown |
|---|---|---|---|
| 01 | `01-delivered-zip-ready.svg` | Desktop: paid; Download all (ready), close date, back-up advice, rules link, Download on each delivered photo, one photo "Not included" with no button, no selection controls | AC-001, AC-020, AC-037, AC-038, AC-039, AC-040, AC-041 |
| 02 | `02-zip-preparing.svg` | Desktop: zip being prepared, Refresh, single downloads stay available | AC-019, AC-041 |
| 03 | `03-zip-failed.svg` | Desktop: zip failed in plain words, no Download all, single downloads, studio contact | AC-022, AC-041 |
| 04 | `04-photo-not-available.svg` | Desktop: one original missing, red banner, the page stays usable | AC-009, AC-041 |
| 05 | `05-closed-no-downloads.svg` | Desktop: gallery closed after delivery, no downloads, how to ask for restoring | AC-007, AC-008, AC-041 |
| 06 | `06-delivered-es.svg` | Desktop, Spanish: same page, "usted" | AC-037, AC-041 |
| 07 | `07-delivered-phone-es.svg` | Phone, Spanish: full-width Download all, two columns, 44 px Descargar buttons | AC-037, AC-042 |
| 08 | `08-delivery-email.svg` | Delivery email: gallery link, close date, count, back-up advice, rules link, no password | AC-025, AC-026, AC-031 |
| 09 | `09-admin-delivered.svg` | Admin: zip ready, email sent, Build again disabled with the reason, Resend available, history | AC-023, AC-029 |
| 10 | `10-admin-zip-failed.svg` | Admin: zip failed with its reason code, Build the zip again enabled, email not sent with reason | AC-023, AC-028, AC-029 |
| 11 | `11-admin-queue-not-set-up.svg` | Admin: zip stays Preparing, notice that the zip queue is not set up | AC-046 |

Criteria with no screen, because nothing is seen: AC-002 to AC-006, AC-010 to AC-018, AC-021, AC-024, AC-027, AC-030, AC-032 to AC-035, AC-044, AC-045. AC-036 (device) is checked in a browser with a real link, not on a screen. AC-042 (device) is checked on screen 07 on a real phone; AC-043 (device) is the walkthrough of screens 01 and 08 to 09; AC-031 (device) is checked on screen 08 with a real mailbox.

## Legend

- **Frame:** the F-05 public header and footer, and the admin frame of F-17/F-18.
- **Pills:** green = good, amber = waiting or working, red = failed, sand = neutral; each carries its word.
- **Buttons:** rust pill = main action; outlined = secondary; grey = disabled, with the reason beside it.
- **Banners:** amber = notice, red = failure, green = confirmation.
- **Thumbnails:** "WCS" stands for the watermarked preview; a faded thumbnail is a photo that was not chosen.

## Open points for layout review

1. **Not-chosen photos stay visible** as faded previews marked "Not included", with no Download button (AC-040). Alternative: hide them after payment.
2. **Download all sits above the grid** so a phone client sees it first; the back-up advice is the next card.
3. **The email does not repeat the password** (the client has it from the first email); it says so.
4. **Zip refresh** is automatic with a visible Refresh button as a fallback (AC-019).

## Usability review

| Finding | Severity | Screen | What changed |
|---|---|---|---|
| The close date on the client screens and the email (Mar 3, 2027) did not match the admin screens (closes Feb 12, 2027, 60 days after Dec 14 publishing), and the session date was after the payment | major | 01-08 | Close date is now Feb 12, 2027 everywhere and the session date Sat Dec 5, 2026 |
| The Spanish page kept English labels ("Keep your photos safe", "Photo n of 40", "Not included", "Showing 8 of 40") | major | 06 | Labels in Spanish ("usted") |
| The Spanish page had no payment-received banner and did not say the photos shown are previews | minor | 06 | Added the banner and the preview sentence; content moved down 64 px, footer moved with it |
| The queue-not-set-up screen had an empty reason beside the Preparing pill and a history line "Zip building" that contradicts the notice | minor | 11 | Reason "queue not set up" beside the pill; history now says "Zip not started (queue not set up)" |

No findings against the owner decisions in the stories (not-chosen photos stay visible, no password in the email, grid keeps previews).

### Open points for the user

None.

## Visual review

Checked by rendering every SVG in headless Chrome and reading the source coordinates.

| Finding | Severity | Screen | What changed |
|---|---|---|---|
| The "Showing 8 of 40" line and the last photo row ran into or under the footer (on 04 the whole second row and its buttons were drawn over the footer) | blocker | 01, 04 | Footer moved below the content (48 px under "Showing n of 40"); canvas heights follow (01 and 06 1284 px, 02 and 03 1220 px, 04 1348 px) |
| "Showing n of 40" sat 8 px above the footer on the other screens | minor | 02, 03, 06 | Same footer move, so the gap is 48 px on every screen |
| The header lacked the "Book a session" button of the F-05 frame, had a stray duplicate "EN" label, and on 06 the language switch had no filled current choice | major | 01-06 | Header is now the F-19 frame: switch with the current language filled, "Book a session" ("Reservar sesión" on 06) at the right edge (x 1042 to 1206) |
| The photo grid ended at x 1122 while the cards above end at x 1206 | major | 01-04, 06 | Four columns of 271 px with 16 px gaps, from x 74 to 1206; Download buttons and "Not included" stay inset 4 px from the card edge |
| Photo label baseline sat 4 px above the centre of its Download button | minor | 01-04, 06 | Labels moved down 4 px |
| Refresh button was not on the card's right padding edge and sat lower than the status line | minor | 02 | Button right edge at x 1182, vertically centred on the status row |
| The status text touched the pill beside it (4 to 6 px) | minor | 02, 03 | Gap widened to 12 px (02: 12, 03: 12) |
| The Delivery card clipped its second row (pill 4 px from the card edge) and the disabled-reason line touched the divider | major | 09, 10, 11 | Second row moved 16 px down, card 32 px taller, content below moved 32 px |

### Open points for the user

None.
