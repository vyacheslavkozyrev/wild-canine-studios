## Screens — Gallery closing, restoring and retention (F-21)

Stories: `spec/specifications/F-21-gallery-closing-restoring-retention/stories.md`. Client screens are the gallery link `/gallery/<token>` (`/es/gallery/<token>`) of a closed gallery, in the F-05 public frame: desktop 1280 px (01, 03, 04, 05), phone 390 px (02). Screens 06–10 are admin pages (English only, decision 31): the booking photos page `/admin/bookings/<id>/photos` (06–09) and the bookings list (10). Screens 11–12 are the two reminder emails. Wireframes: layout, content and states; colours, fonts and wording are placeholders.

The gallery after a restore (password page, then the gallery) reuses the F-18 password screens (`F-18-client-gallery/08-password-form.svg`) and the F-19/F-20 gallery screens unchanged. The cancel return from Stripe shows screen 01 again.

## Screens

| # | File | Screen and state | Criteria shown |
|---|---|---|---|
| 01 | `01-closed-restorable.svg` | Desktop: closed, no photos, fee, 14 days, not guaranteed, storage end, back-up advice, Restore button; also the cancel return | AC-008, AC-009, AC-011, AC-014, AC-018 |
| 02 | `02-closed-restorable-phone-es.svg` | Phone, Spanish: same page, full-width 48 px button | AC-009, AC-011, AC-013 |
| 03 | `03-closed-photos-deleted.svg` | Desktop: photos deleted, no fee, no button, contact | AC-010, AC-035 |
| 04 | `04-payment-confirming.svg` | Desktop: back from Checkout, payment being confirmed, still closed, refreshes by itself | AC-017 |
| 05 | `05-payments-not-set-up.svg` | Desktop: Restore disabled with the reason, contact | AC-015 |
| 06 | `06-admin-open.svg` | Admin: open gallery, dates, status Open, no restoring payments, reminder history (sent or failed only) | AC-045, AC-046 |
| 07 | `07-admin-closed.svg` | Admin: status Closed, reminder history (sent or failed only; reminders not yet due are not listed) without an address | AC-045, AC-046 |
| 08 | `08-admin-restored-needs-refund.svg` | Admin: restored, reopened-until date, two restoring payments, one flagged Needs a refund (flag only, no button; refund on Stripe), a failed reminder with its reason code | AC-027, AC-028, AC-042, AC-045, AC-046 |
| 09 | `09-admin-photos-deleted.svg` | Admin: photos deleted, no photo or download action, records kept | AC-032, AC-045, AC-048 |
| 10 | `10-admin-bookings-list.svg` | Admin list: gallery status and close and deletion dates per session, none without a gallery | AC-047 |
| 11 | `11-email-closing-reminder.svg` | Email: closing reminder, link, close date, back-up advice, restoring note, no password | AC-039 |
| 12 | `12-email-deletion-reminder.svg` | Email: deletion reminder, deletion date, restoring offer with the fee | AC-039 |
| 13 | `13-payment-not-started.svg` | Desktop: Checkout could not be started; red banner, nothing charged, button enabled to try again | AC-014, AC-015 |

_Screen 10 draws six columns. The built list keeps the Service, Date asked or slot, Release and Deposit due columns that F-14, F-15 (AC-029) and F-16 need, and adds Gallery, Closes and Deletion date; on a phone each date cell shows its own label._

Criteria with no screen, because nothing is seen: AC-001 to AC-007, AC-012, AC-016, AC-019, AC-021 to AC-026, AC-029 to AC-031, AC-033, AC-034, AC-036 to AC-038, AC-040, AC-041, AC-043, AC-044, AC-049 to AC-052. AC-013 (device) is checked on screen 02 on a real phone; AC-020 (device) is the walkthrough of screens 01, 04 and the F-18 password page with a Stripe test card.

## Legend

- **Frame:** the F-05 public header and footer, and the admin frame of F-17 to F-20.
- **Pills:** green = good, amber = waiting or notice, red = failed, sand = neutral; each carries its word.
- **Buttons:** rust pill = main action; outlined = secondary; grey = disabled, with the reason beside it.
- **Banners:** amber = notice, red = failure, green = confirmation.

## Open points for layout review

1. **The closed page is one card** with the fee, the 14 days, "not guaranteed", the storage end date and the back-up advice above the button, so the client reads the terms before paying.
2. **No password on the closed page** (owner decision D2): anyone with the link can pay; the page shows no photo.
3. **The "needs a refund" flag** sits beside the payment as a flag only, with a note to refund on Stripe (D4, D8: no manual action on the admin page); the SVG of screen 08 still draws a Refund button and "not due" rows, which the built page does not have.
4. **Reminder history on the admin page** shows kind, date and result only, never an email address.
5. **Dates are the end of the day in Chicago** everywhere on the admin pages.

## Usability review

| Finding | Severity | Screen | What changed |
|---|---|---|---|
| No state for a Pay that fails to open Checkout (Stripe error): the client would reach a dead end | major | new 13 (from 01) | Added screen 13: red banner "We could not open the payment page. You were not charged. Please try again, or write to us.", button enabled as "Try again" |
| The date row "Photos deleted" shows a future date, so it reads as already done | minor | 06, 07, 08, 09, 10 | Row and column renamed "Deletion date"; the status keeps "Photos deleted" |
| Same action named "Restore your gallery" in the email and "Restore the gallery" on the page | minor | 12 | Email button now "Restore the gallery" |
| Disabled button reason used the word "set up" (implementation) | minor | 05 | Reason now "Online payment is not available right now, so this button is off." |

### Open points for the user

1. The reminder failure pill on screen 08 shows the raw reason code (`not_configured`). Stories AC-046 ask for the code; options: keep the code only, or add a plain phrase beside it (for example "email not set up"). Kept as drawn.
2. The closed page (01) lets anyone holding the link pay (owner decision D2); no change made.

## Visual review

| Finding | Severity | Screen | What changed |
|---|---|---|---|
| Banner text sat low in its 38 px box (baseline 4 px too far down) | minor | 01, 02, 03, 04, 05, 13 | Baseline moved up 4 px so the text is centred in the banner (screen 05: both banners) |
| Card taller than its content, leaving a large empty block inside the card | minor | 02 (680 to 450 px), 05 (300 to 260 px) | Card heights reduced; free space now sits below the card |
| Gallery pill ended 9 px from the Closes column ("Photos deleted") | minor | 10 | Closes column moved to x 920 and Deletion date to x 1060 (header and rows) |

Checked and left as drawn: shared frame (top bar, navigation, footer, dividers) is identical across the set; type sizes stay within the set's classes; contrast and colour roles follow the legend, and every state also carries its word.

### Open points for the user

1. The reminder failure pill on screen 08 shows the raw reason code (`not_configured`); keep the code only or add a plain phrase beside it (carried over from the usability review).
2. The closed page (01) lets anyone holding the link pay (owner decision D2); no change made.
