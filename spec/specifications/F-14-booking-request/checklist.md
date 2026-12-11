# Manual checklist — Booking request (F-14)

Setup for both criteria: Docker running, `.env.local` filled (`CLAUDE.md` Setup).

```
docker run --rm --detach --name cosmos-emulator --publish 8081:8081 --publish 1234:1234 mcr.microsoft.com/cosmosdb/linux/azure-cosmos-emulator:vnext-preview
(cd source && npm run seed -w @wcs/server)
(cd source && npm run dev -w @wcs/web)
```

For the phone steps open `http://<computer-ip>:3000/book` (English) or `http://<computer-ip>:3000/es/book` (Spanish) on the phone (same network), or use the browser's device mode.

## AC-038 [device]

Do the steps once at `/book` (English has no prefix) and once at `/es/book`.

1. Pick a service that takes date and band choices. Tap each field.
   Expected: the email field opens the email keyboard, the phone field the telephone pad; the location, names and notes open the normal keyboard.
2. Choose up to three dates with a time of day (morning, midday, afternoon or golden hour).
   Expected: the dates and the bands are easy to hit with a thumb (44 px targets) and nothing is cut off or needs sideways scrolling.
3. Choose the Holiday mini.
   Expected: the slot list is easy to read and tap; the date, the time window and the delivery date are fully visible.
4. Add pets, fill the rest and send.
   Expected: the receipt replaces the form, in the page language, with nothing cut off.
5. Send once with a required field empty.
   Expected: the error is beside the field, the first error is in view, and typed values are kept.

Result: PASS (2026-12-10, reported by the user)  Notes:

## AC-039 [device]

Use a desktop browser. `EMAIL_CONNECTION` is optional: without it the request is still stored and the two emails are not sent.

1. Open `http://localhost:3000/book`, choose a service with date choices, fill the form with test data and send.
   Expected: the receipt shows.
2. Look at the stored booking without printing client data into a shared log: open the emulator's Data Explorer at `http://localhost:1234`, open the `bookings` container (database `wcs`) and the newest document with `type` `booking`. Do not paste or copy the document into a chat, a ticket or a log.
   Expected: `status` is `requested`; the service, the choices and the time of the request are there.
3. With `EMAIL_CONNECTION` set, check the test inbox and the studio inbox.
   Expected: the receipt email reaches the address you entered, in the form's language; the studio notification reaches the studio address. Without it, none arrives and step 1 and 2 still pass.
4. Holiday mini: in the form choose the Holiday mini, pick one free slot and send. Open the holiday date (`type` `holidayDate` in `holidays`) in the Data Explorer, or `/admin/holidays`, and look at the slot.
   Expected: the slot is `held` for that booking; reloading `/book` no longer lists it.
5. Delete the test booking and release the held slot, or reseed, so the data is clean.

Result: PASS (2026-12-10, reported by the user)  Notes: the sending of the two emails was not exercised, because `EMAIL_CONNECTION` is not set locally (the request was stored and the receipt shown, as AC-026 requires); the emails are first seen when the app runs with a real connection, for example at the first Azure deployment (F-32).

## Note for F-32 (first Azure deployment)

Re-check the deferred item from F-14 T011: a request with no `X-Forwarded-For` header shares one `unknown` rate-limit bucket (`source/apps/web/app/api/book/book-endpoint.ts`). Container Apps ingress should always set the header; confirm it on the deployed site.
