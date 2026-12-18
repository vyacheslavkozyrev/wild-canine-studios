# Manual checklist — Gallery closing, restoring and retention (F-21)

Two criteria need a person and a phone: AC-013 and AC-020. None has been run yet; each result line below is empty until someone fills it in.

## Setup

- The setup of F-17 to F-20: the Cosmos emulator, Azurite, a published gallery, `stripe listen --events checkout.session.completed,refund.created,refund.updated,charge.refunded --forward-to localhost:3000/api/stripe/webhook`, test-mode Stripe keys only.
- Seed again so the two reminder texts and the `## Closed gallery` section of the `gallery` page text exist: `npm run seed -w @wcs/server` (or re-save at Content → Emails and Content → Pages). Without the section the closed page shows the "try again" notice.
- `source/apps/jobs/local.settings.json` has `GALLERY_LIFECYCLE_SCHEDULE`, `SITE_URL` and `GALLERY_COOKIE_SECRET` (the web app's value). Run `npm run build` in `source/`, then `func start` in `source/apps/jobs`. It must list `gallery-lifecycle: timerTrigger`.
- For the phone, run the dev server with `npx next dev -H 0.0.0.0` in `source/apps/web`, set `SITE_URL` to `http://<computer's address>:3000`, and open the gallery link at that address on a phone about 390 px wide. Stripe Checkout must be reachable from the phone.

## Local walkthrough (closing a gallery)

1. Use a published gallery. In the Data Explorer (`http://localhost:1234`) set its `closesAt` to a past instant, and keep `deleteAfter` in the future.
2. Run the job once: `curl -X POST -H 'Content-Type: application/json' -d '{}' http://localhost:7071/admin/functions/gallery-lifecycle`.
   Expected: the log says `gallery-lifecycle: close finished`; the booking's gallery is closed; `/admin/bookings/<id>/photos` and the bookings list show it closed. This call has not been tried against this app yet.
3. Open `/en/gallery/<token>`.
   Expected: the closed page, with no password field and no photo.

## AC-013 [device] the closed page on a phone

Use a closed gallery whose photos are still stored (the walkthrough above), once in English and once in Spanish.

1. Open the gallery link on the phone.
   Expected: the page says the gallery has closed, shows the restoring fee ($20 at launch) and the number of days it reopens, says that restoring is not guaranteed and gives the back-up advice; the text is readable without zooming; Spanish uses "usted".
2. Look at the page without scrolling past the Restore button (labelled "Restore the gallery · $20").
   Expected: the fee, the "not guaranteed" line and the back-up advice are all visible above the button.
3. Measure the Restore button (browser inspector in device mode, or a screenshot).
   Expected: at least 44 px high, and easy to hit with a thumb.
4. Set `deleteAfter` to a past instant and reload.
   Expected: the page says the photos are no longer stored, with no fee, no Restore button and a way to contact the studio.

Result: NOT RUN. The closed page was seen on a computer only; the phone checks (English, Spanish, 44 px button, photos-deleted state) were not done. Accepted by the user on 2026-12-18.

## AC-020 [device] restoring with a Stripe test card on a phone

Use a closed gallery whose photos are still stored, with `stripe listen` running.

1. On the closed page press the Restore button.
   Expected: Stripe Checkout opens for the restoring fee only.
2. Press Back (the cancel address).
   Expected: the closed page again; no payment is recorded and no date changed.
3. Press the Restore button again and pay with the test card `4242 4242 4242 4242` (any future date, any CVC).
   Expected: the return page says the payment is being confirmed, not that the gallery is reopened.
4. Wait without reloading (the page reads again every 4 seconds, up to 15 times).
   Expected: the page refreshes by itself; once the webhook has run it shows the password page.
5. Enter the gallery's password (unchanged).
   Expected: the gallery opens with its photos.
6. Open `/admin/bookings/<id>/photos`.
   Expected: the gallery shows as reopened until the end of the day 14 days after the payment, and the restoring payment is listed.
7. Optional: pay a restoring fee for a gallery that is already open again, or one past its deletion date, if you can reproduce it.
   Expected: the admin panel flags the payment "needs a refund" and has no button; the refund is made on Stripe.

Result: PARTLY RUN, on a computer, not a phone (2026-12-18). Confirmed after the T024 fix: Checkout and the test payment, the webhook recording the $20 `restoring` payment and reopening the gallery until Dec 31 (checked in the database), the booking back to `delivered`, the password page, and the gallery opening. The first attempt failed with a 503 (the booking was not returned to `delivered`; fixed in T024, the booking repaired by hand and the event resent). Not confirmed: Back from Checkout (step 2), the admin panel after the restore (step 6), the late payment (step 7). Not run on a phone. Accepted by the user on 2026-12-18.
