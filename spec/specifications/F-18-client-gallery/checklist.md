# Manual checklist — Client gallery (F-18)

Two criteria need a person and real hardware: AC-034 (a phone and a desktop) and AC-046 (the whole flow, locally). AC-046 needs no Azure; AC-034 can be done on the local run through a phone on the same network, and is repeated on the deployed site when it exists.

## Setup and things the earlier tasks left for the manual side

- **Databases seeded before F-18:** re-save the email texts `gallery-published` and `gallery-access-resent` at Content → Emails (the old copies lack them or the new fields), and rerun `(cd source && npm run seed -w @wcs/server)` for the new `gallery` page text. Rerunning is safe.
- **`GALLERY_COOKIE_SECRET`:** set it in `source/apps/web/.env.local` (`openssl rand -base64 48`); in Azure it is the Key Vault secret `gallery-cookie-secret` (`infra/README.md`, "Secrets"). Without it the gallery cannot be opened or published. Rotating it invalidates every issued link and every unlocked cookie: the photographer must send each link again.
- **The attempt guard is in memory:** 5 wrong tries in 15 minutes per link and per client address; a right password clears the link's count. It is per replica (the site runs one) and a restart clears every counter. If the site ever runs several replicas, a durable store must replace it (`architecture.md` decision 45).
- **The closed notice carries a fee line.** Restoring a closed gallery belongs to F-21: this feature shows the notice only.
- **The admin closed state belongs to F-21:** the Photos page of a booking whose gallery has closed is not designed here; do not report it as a defect of F-18.
- **The client's email is not shown after publishing:** the published panel shows the link, the close date and the email status, not the address. This is intended.
- The setup for the walkthrough is that of F-17: the Cosmos emulator, Azurite, `func start` in `source/apps/jobs` for the previews, and `PHOTOS_BLOB_CONNECTION` and `PHOTOS_QUEUE_CONNECTION` in `.env.local`.

## AC-034 [device]

Prepare a gallery published with at least 30 ready photos (a mix of landscape and portrait). Use a real phone (about 390 px wide) and a desktop browser (1280 px or wider). For the phone, run the dev server with `npx next dev -H 0.0.0.0` in `source/apps/web` and open `http://<computer's address>:3000/en/gallery/<token>`, or use the deployed site.

1. Open the link on the phone.
   Expected: the password form is readable without zooming; the field and the button are easy to tap (at least 44 px); the labels and notices are in English and make sense.
2. Enter a wrong password, then the right one.
   Expected: the wrong one shows the error and the number of tries left in plain words; the right one opens the gallery.
3. Look at the facts card and the grid.
   Expected: the service, how many photos to choose, the close date and the back-up advice are readable; the rules link opens; the grid has fixed boxes (nothing jumps while images load) and scrolls smoothly; the first screen of previews appears quickly on a mobile connection (switch Wi-Fi off, or throttle to Fast 4G, and note how long the first previews take).
4. Open a photo, use Next, Previous and Close; on the desktop also the arrow keys and Escape.
   Expected: the viewer fits the screen in portrait and landscape; the description is read; there is no download button; pressing and holding the photo gives no save menu offering the original (previews only, watermarked).
5. Repeat steps 1 to 4 on the desktop; then switch to Spanish (`/es/gallery/<token>`).
   Expected: the same layout, texts in Spanish with "usted", nothing cut off.

Result: passed, confirmed by the user on 2026-12-15.

## AC-046 [device] local walkthrough (Cosmos emulator and Azurite, no Azure)

```
docker run --rm --detach --name cosmos-emulator --publish 8081:8081 --publish 1234:1234 mcr.microsoft.com/cosmosdb/linux/azure-cosmos-emulator:vnext-preview
docker run --rm --detach --name azurite --publish 10000:10000 --publish 10001:10001 --publish 10002:10002 mcr.microsoft.com/azure-storage/azurite
(cd source && npm run seed -w @wcs/server)
(cd source && npm run dev -w @wcs/web)
(cd source && npm run build) && (cd source/apps/jobs && func start)
```

Use a confirmed booking in `in_editing` whose photos are all Ready (upload as in the F-17 checklist). Use an email address you can read as the client's if `EMAIL_CONNECTION` is set.

1. Publish: at `/admin/bookings/<id>/photos` press Publish and confirm.
   Expected: the page shows the link, the password once and the close date; reloading the page does not show the password again; upload and remove are gone.
2. Email: with `EMAIL_CONNECTION` set, read the email; without it, the page says the email was not sent.
   Expected: the email holds the link and the password, in the client's language. Not run without a connection.
3. Open the link on a phone (see AC-034 for how). Do not enter the password yet.
4. Enter a wrong password five times.
   Expected: the fifth shows no tries left; the next try, even with the right password, shows the lock notice with the minutes to wait, and is refused for 15 minutes.
5. Reset the lock: stop and restart the dev server (the guard is in memory). Enter the right password.
   Expected: the previews appear.
6. Change the password: on the Photos page choose Change password and confirm, copy the new one. On the phone, reload (the old cookie).
   Expected: the old unlocked session is refused and the form is shown; the old password is refused; the new one opens the gallery.
7. Press Send link again on the Photos page (after a failed first email the button is Send again).
   Expected: the status shows sent (or not sent without a connection); the email arrives with the same link and no password (the client keeps the one from the first email; after Change password, the email of step 6 holds the new one).
8. Language switch: in the gallery, switch between English and Spanish.
   Expected: the page changes language and the token in the address stays the same; the gallery stays unlocked.
9. Closed gallery: in the Data Explorer (`http://localhost:1234`), `bookings` container, set the booking's gallery `closesAt` to a past date and reload the link.
   Expected: only the closed notice with its fee line is shown, no previews; the preview image addresses opened earlier no longer load.
10. A wrong link: change one character of the token.
   Expected: the same "not found" page as any unknown address (it does not say whether the gallery exists).

Result: passed, confirmed by the user on 2026-12-15.
