# Manual checklist — Session rules and photo release (F-15)

Setup for all three criteria: Docker running, `.env.local` filled with the release variables, `apps/jobs/local.settings.json` copied from the example (`CLAUDE.md` Setup). Email is optional; without `EMAIL_CONNECTION` no mail arrives and the steps that need it say so.

```
docker run --rm --detach --name cosmos-emulator --publish 8081:8081 --publish 1234:1234 mcr.microsoft.com/cosmosdb/linux/azure-cosmos-emulator:vnext-preview
docker run --rm --detach --name azurite --publish 10000:10000 --publish 10001:10001 --publish 10002:10002 mcr.microsoft.com/azure-storage/azurite
(cd source && npm run seed -w @wcs/server)
(cd source && npm run dev -w @wcs/web)
(cd source && npm run build)
(cd source/apps/jobs && func start)   # Azure Functions Core Tools; the jobs package has no start script; verified 2026-12-11 to start and list `release-copy: queueTrigger`; a queue message and the sent mail are checked below
```

If the emulator was seeded before F-15, re-save the `booking-received` and `release-signing-request` texts at Content → Emails first (or reset the emulator and rerun the seed).

For the phone steps open `http://<computer-ip>:3000/book` (English) or `http://<computer-ip>:3000/es/book` (Spanish) on the phone (same network), or use the browser's device mode.

## AC-044 [device]

Do the steps once at `/book` and once at `/es/book`.

1. Fill the booking form, name one child and add two other adults (name and email each).
   Expected: the signer's role is parent or guardian; every label is visible; nothing is cut off or needs sideways scrolling.
2. Read the rules and the release text.
   Expected: both are readable on the phone in the page language.
3. Tap each of the four choices, the partner box, the rules box and the consent box.
   Expected: each is easy to hit with a thumb; nothing is preselected.
4. Type the signature and send.
   Expected: the receipt replaces the form, in the page language, and shows the release and the other adults.

Result: Not confirmed. Feature closed at the user's request on 2026-12-11. Notes: phone check of the form not reported.

## AC-045 [device]

Do it once in English and once in Spanish, with a real browser, the emulator, Azurite and the job running.

1. Send a request with one other adult.
   Expected: the booking and the client's release are stored; the receipt shows the release.
2. Check the job's terminal.
   Expected: the copy is delivered; the PDF is in the `AGREEMENTS_DIR` folder.
3. With email configured, open the adult's email and follow the link (`/release/<token>` or `/es/release/<token>`).
   Expected: the signing page opens in the language of the email; sign with a choice.
4. Open the second use of the same link.
   Expected: the closed page, the same answer as for any closed link.
5. Open both PDF copies (the client's and the adult's).
   Expected: each opens, shows the exact release text, the choice, the name, the date and the text version, and reads correctly in the language signed. A name in a non-Latin script shows as `?` with a note (known limit).

Result: Not confirmed. Feature closed at the user's request on 2026-12-11. Notes: queue, job and PDF copy worked; the email send was rejected by Azure (the email domain was not verified or linked yet). Verify the delivery and the signing link once the domain works.

## AC-046 [device]

1. Sign in at `/admin` and open Bookings, then the booking of AC-045.
   Expected: the signed and the missing signers are listed.
2. Open a copy.
   Expected: the PDF opens.
3. Resend the link of a pending adult.
   Expected: the status confirms; the old link no longer works.
4. Record a change received in writing with a date.
   Expected: it shows in the history with its date; the signed release is unchanged.

Result: Not confirmed. Feature closed at the user's request on 2026-12-11. Notes: the admin resend of a copy reached the queue and the job; the rest of the page was not reported. Verify the email part with AC-045.
