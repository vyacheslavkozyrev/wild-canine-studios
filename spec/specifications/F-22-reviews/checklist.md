# Manual checklist — Reviews (F-22)

Three criteria need a person and a phone: AC-021, AC-030 and AC-039. None has been run yet; each result line below is empty until someone fills it in.

## Setup

- The setup of F-17 to F-20: the Cosmos emulator, Azurite, a published gallery, `stripe listen --events checkout.session.completed,refund.created,refund.updated,charge.refunded --forward-to localhost:3000/api/stripe/webhook`, test-mode Stripe keys only. `GALLERY_COOKIE_SECRET` and `SITE_URL` are set in `source/apps/web/.env.local`; `EMAIL_CONNECTION` is needed to receive the invitation (without it, use Resend later).
- Seed again so the `review-invitation` text has `{closesOn}`: `npm run seed -w @wcs/server` (or re-save the text at Content → Emails).
- Run `npm run build` in `source/`, then `func start` in `source/apps/jobs` (the delivery job of F-20).
- For the phone, run the dev server with `npx next dev -H 0.0.0.0` in `source/apps/web`, set `SITE_URL` to `http://<computer's address>:3000`, and open the links at that address on a phone about 390 px wide.
- Restart the dev server to clear the in-memory limit on submits.

## Local walkthrough

1. Pay an order on a published gallery (F-19) with the test card `4242 4242 4242 4242`, so the delivery runs.
   Expected: the delivery email and then the review invitation are sent; `/admin/bookings/<id>/photos` shows the Review invitation panel as Sent. If no email service is set, the panel shows Not invited yet or Not sent: press Resend invitation on it.
2. Open the review link from the email (`/review/<token>`; `/es/review/<token>` for a Spanish booking).
   Expected: the form with the rating, Name as shown, Your review, the discount and business-connection boxes and the "I am 18 or older" box.
3. Wait at least 5 seconds (the form refuses an earlier send), fill in the form and send.
   Expected: the thank-you page; the studio gets the `review-submitted` notice; opening the link again shows the same thank-you page.
4. Open `/admin/reviews`.
   Expected: the review is under waiting, the menu badge counts it. Publish it.
5. Open `/reviews` and `/es/reviews`.
   Expected: the review appears with its name, stars, date and language label, and the average and the published count; nothing waiting or removed is listed.
6. In the admin remove the review with a reason.
   Expected: it disappears from both public pages at once; the admin lists it as removed.
7. Optional: press Resend invitation on a booking whose review is still Sent (not yet submitted).
   Expected: the old link shows the neutral "link not valid" page; the new one works.

## AC-021 [device] the review form on a phone

Use a fresh review link, once in English and once in Spanish (screen 03).

1. Open the link on the phone.
   Expected: the form fits 390 px with no sideways scroll.
2. Tap each star.
   Expected: each target is at least 44 x 44 px and easy to hit with a thumb; the chosen rating is shown.
3. Tap the text field and type.
   Expected: the on-screen keyboard does not hide the Send button (it can be reached by scrolling).
4. Send the form.
   Expected: the thank-you page appears.

Result: not reported; accepted by the user's instruction to close the feature (2026-12-18).

## AC-030 [device] the admin Reviews page on a phone

Use at least one long review waiting and one more to remove (screen 14).

1. Open `/admin/reviews` on the phone.
   Expected: a long review can be read in full, with no clipped text.
2. Publish the long review.
   Expected: the "Publish this review?" dialog appears; after Publish the review moves to Published.
3. Remove another review with a reason.
   Expected: in the "Remove this review?" dialog Remove review is off until a reason is chosen, and then the review moves to Removed.
4. Measure the buttons of each row (inspector in device mode, or a screenshot).
   Expected: each is at least 44 px high.

Result: not reported; accepted by the user's instruction to close the feature (2026-12-18).

## AC-039 [device] the public reviews page, phone and desktop

Publish a review with a very long name and a very long text, one with the discount or gift disclosure and one in the other language (screens 08 to 10).

1. Open `/reviews` and `/es/reviews` at 1280 px and on the phone.
   Expected: long names and text wrap inside the cards; the language label and the disclosure label do not overlap the text.
2. Check the contrast of the stars and the disclosure labels (inspector or a contrast tool).
   Expected: at least 4.5:1 for the text, 3:1 for the stars.
3. Read the page with a screen reader (VoiceOver on the phone or the computer).
   Expected: the list is announced as a list of reviews, and each rating is read as a number ("5 out of 5"), not as a row of star symbols.

Result: not reported; accepted by the user's instruction to close the feature (2026-12-18).

## Note: the screens against the built pages

The comparison in a browser of the built pages with screens 08 to 11 and 14 (`spec/design/features/F-22-reviews/`) was deferred and has not been done. It is to be made together with the checks above: layout, labels and states of each screen against the page.
