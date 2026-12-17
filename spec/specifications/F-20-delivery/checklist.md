# Manual checklist — Delivery (F-20)

Four criteria need a person, a mailbox, a phone or real storage: AC-031, AC-036, AC-042 and AC-043. None has been run yet; each result line below is empty until someone fills it in.

## Setup

- The setup of F-17, F-18 and F-19: the Cosmos emulator, Azurite, a published gallery, `stripe listen --events checkout.session.completed,refund.created,refund.updated,charge.refunded --forward-to localhost:3000/api/stripe/webhook`, test-mode Stripe keys only.
- New for F-20: `DELIVERY_QUEUE_CONNECTION=UseDevelopmentStorage=true` in `source/apps/web/.env.local` and `DELIVERY_QUEUE` in `source/apps/jobs/local.settings.json`. The zips are stored through `PHOTOS_BLOB_CONNECTION`. See CLAUDE.md.
- Run `npm run build` in `source/`, then `func start` in `source/apps/jobs`. It must list `delivery-zip: queueTrigger`.
- For AC-031, `EMAIL_CONNECTION` must be set. Seed (or re-save) the `delivery` email text first: `npm run seed -w @wcs/server`, or Content → Emails.
- Use a booking with at least four Ready photos, of which two or three are selected and paid.

## Behaviours to look for

- **Without the zip job:** the Download all card says Preparing, and single Download buttons still work.
- **Old email text:** a database seeded before F-20 sends no delivery email (recorded as `text_missing`), and the payment and the delivery still succeed.
- **Admin panel:** `/admin/bookings/<id>/photos` shows the delivery email state, Resend the delivery email, and the zip state.

## AC-031 [device] the delivery email on a real mailbox

Use two paid bookings with a real mailbox as the client address, one in English and one in Spanish.

1. Pay (or confirm) the order of each booking.
   Expected: one delivery email arrives per booking, in the booking's language, Spanish with "usted".
2. Read each email on a phone.
   Expected: it shows the close date, the number of delivered photos and the advice to back up; the layout is readable; no password and no download link appear.
3. Open the gallery link and the link to the rules.
   Expected: the gallery asks for its password; the rules page opens in the same language.
4. Press Resend the delivery email in the admin panel.
   Expected: a second email arrives and the panel shows the new time.

Result: passed (owner, 2026-12-17)

## AC-036 [device] short-lived links and private originals

Run against Azurite first, then against Azure storage once it is available.

1. In the unlocked, paid gallery press Download on a photo and copy the address of the file request (browser network panel or the saved link).
   Expected: pasted in a new tab, it downloads the original at full size.
2. Wait until the link's expiry and open it again.
   Expected: it no longer works (403).
3. Open the plain blob URL of the same original, without the SAS query.
   Expected: 403 or 404.
4. Do the same for the zip: copy its link, check the expiry and the plain URL in the `deliveries` container.
   Expected: the same results.
5. Check that the shared-key SAS that the code makes works on Azurite, and that in Azure the SAS made with the managed identity works. Both were tested with fakes only.
   Expected: the downloads of steps 1 and 4 succeed in both.
6. Check the blob rename or copy that writeZip uses to publish the finished zip, on Azurite and on Azure (the tests use a fake).
   Expected: the final zip blob exists once with the right size and no temporary blob is left in `deliveries`.

Result: passed (owner, 2026-12-17)

## AC-042 [device] downloads on a phone

Run the dev server with `npx next dev -H 0.0.0.0` in `source/apps/web` and open `http://<computer's address>:3000/en/gallery/<token>` on a phone about 390 px wide. Azurite must be reachable from the phone at the same address, or use Azure storage.

1. Unlock a paid gallery and press Download on a photo.
   Expected: the original file is saved (not a preview, not opened in a tab) and it has no watermark.
2. Press Download all when the zip is ready.
   Expected: the zip downloads on a mobile connection and opens.
3. Measure the Download buttons.
   Expected: each is at least 44 px high and wide.
4. Repeat in Spanish (`/es/gallery/<token>`).
   Expected: the same layout, texts with "usted", nothing cut off.

Result: passed (owner, 2026-12-17)

## AC-043 [device] local walkthrough

1. Open the gallery, select the included count plus one extra and pay with the test card 4242 4242 4242 4242 (with `stripe listen` running).
   Expected: the page shows finishing, then Paid.
2. Look at the gallery after payment.
   Expected: the paid photos show at full size without a watermark with Download buttons, and Download all shows Preparing until the job runs.
3. Make sure `func start` is running.
   Expected: the zip becomes Ready, and the page updates without a manual reload or after one.
4. Check the mailbox of the booking.
   Expected: the delivery email is received.
5. Download the zip and open it.
   Expected: it holds only the chosen photos, at full size, without a watermark.
6. Check the admin panel.
   Expected: the email state is sent and the zip state is ready.

Result: passed (owner, 2026-12-17)
