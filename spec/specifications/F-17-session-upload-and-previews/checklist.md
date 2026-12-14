# Manual checklist — Session upload and watermarked previews (F-17)

Two criteria need a person and real hardware: AC-017 (a big upload to Azure) and AC-029 (the watermark on real photos). Both need the deployed site (`infra/README.md`, "Session photos (F-17)"), so they wait for the Azure deployment. The local walkthrough at the end checks the whole flow on Azurite and needs no Azure.

Setup for the Azure checks: the site deployed with the F-17 infrastructure, the photographer signed in at `/admin` **on the custom domain**, and a confirmed booking (F-16). The blob service allows the custom domain and `www.` only (CORS): on the Container App's own `*.azurecontainerapps.io` address the browser refuses the upload, which is expected and not a failure.

## AC-017 [device]

Prepare about 50 real originals: a mix of sizes, JPEG, PNG and WebP, and at least one file over 100 MB (a large TIFF-sized JPEG or a stitched panorama). HEIC files are not accepted; convert them first.

1. Open the booking at Bookings, then Photos. Drop all the files on the drop area at once.
   Expected: every file shows a row with a progress bar that moves; the page stays responsive (scrolling, the menu and the other tabs of the admin work during the upload); nothing is sent through the web app (the browser's network panel shows the `PUT` requests going to the storage account's blob address).
2. Watch the large file.
   Expected: it uploads in blocks with its own progress and finishes; there is no size error.
3. When the uploads finish, wait for the previews.
   Expected: the photos go from Uploading to Processing to Ready; the summary counts match; the list refreshes by itself.
4. Upload another batch of about 10 files. While they upload, switch the network off for about 20 seconds (the browser's offline mode, or turn off Wi-Fi), then switch it on.
   Expected: the files that failed (after 3 tries) show "Upload failed after 3 tries." with **Retry**; **Retry** on each file uploads it (there is no retry-all button); the files already done are not uploaded again; in the end every file is Ready and none is doubled.
5. Remove one ready photo and one failed upload, then reload the page.
   Expected: both are gone after the confirmation, and the list matches after the reload.

Result: _not run yet (waits for the Azure deployment)._

## AC-029 [device]

Use three real photos: a light one (snow, a white dog on a bright day), a dark one (a black dog, indoors, or at dusk) and a portrait one (taller than wide). Upload them as in AC-017 and wait until they are Ready.

1. Open each preview in the Photos page and look at it at full screen size.
   Expected: the watermark (the mark and the studio name) is visible and readable on the light, the dark and the portrait photo; the photo is still easy to judge (sharpness, expression, composition).
2. Try to crop the watermark away in your head, or in an image editor on a saved copy of the preview.
   Expected: removing the mark means cutting off a large part of the photo; a corner crop does not remove it.
3. Check the studio name's lettering on the preview made on the Azure jobs host.
   Expected: the name is drawn with a proper serif or sans font, not empty or as boxes. The mark and the name text use Fraunces or Nunito with Georgia and Arial as fallbacks, drawn by the fonts installed on the host; if the host has none of them, the preview may carry the mark without the name. If so, report it: the fix is to convert the text to paths or install a font on the jobs host.
4. The photographer looks at the three previews and judges them.
   Expected: the photographer accepts the watermark (its size and strength). If not, note what to change (opacity, size, position) so the artwork in `source/packages/server/assets/` can be adjusted.

Result: _not run yet (waits for the Azure deployment)._

## Local walkthrough with Azurite (AC-047, no Azure)

Setup: Docker running with the Cosmos emulator and Azurite, `.env.local` filled as in `CLAUDE.md` Setup, plus `PHOTOS_BLOB_CONNECTION=UseDevelopmentStorage=true` and `PHOTOS_QUEUE_CONNECTION=UseDevelopmentStorage=true`. `source/apps/jobs/local.settings.json` is copied from the example with `COSMOS_KEY` filled; its `PHOTOS_QUEUE` and `PHOTOS_BLOB_CONNECTION` stay `UseDevelopmentStorage=true`.

```
docker run --rm --detach --name cosmos-emulator --publish 8081:8081 --publish 1234:1234 mcr.microsoft.com/cosmosdb/linux/azure-cosmos-emulator:vnext-preview
docker run --rm --detach --name azurite --publish 10000:10000 --publish 10001:10001 --publish 10002:10002 mcr.microsoft.com/azure-storage/azurite
(cd source && npm run seed -w @wcs/server)
(cd source && npm run dev -w @wcs/web)
(cd source && npm run build) && (cd source/apps/jobs && func start)   # lists photo-preview: queueTrigger
```

1. Without the queue first: remove `PHOTOS_QUEUE_CONNECTION`, restart the web app, and open `http://localhost:3000/admin/bookings/<id>/photos` of a confirmed booking.
   Expected: the page says "Previews are not set up"; a photo you upload is kept and stays Processing. Put the variable back and restart the web app.
2. Upload: drop two or three JPEG, PNG and WebP files; also try a `.heic` file.
   Expected: the files upload with progress; the HEIC file is skipped with the notice "1 file was skipped" and "Only JPEG, PNG and WebP photos can be uploaded: <name>.", and the other files keep uploading. To be verified: whether Azurite accepts the browser's cross-origin `PUT` from `http://localhost:3000` without a CORS rule. If the browser blocks it, add a rule once (`az storage cors add --services b --methods PUT OPTIONS --origins http://localhost:3000 --allowed-headers '*' --exposed-headers '*' --max-age 3600 --connection-string UseDevelopmentStorage=true`, or Azure Storage Explorer) and note the result here. The `originals` and `previews` containers are created by the app on first use.
3. Preview: with `func start` running, wait a few seconds.
   Expected: the photos go Processing, then Ready, with a thumbnail that carries the watermark. With `func start` stopped they stay Processing until it runs again.
4. Failure and retry: upload a text file renamed to `broken.jpg`.
   Expected: the photo shows Failed with the reason "The file is not an image." and only **Remove** (no **Retry preview**: a retry cannot work for a file that is not an image). **Retry preview** appears only for "Preview failed after 3 tries.", which is hard to provoke locally, so it is covered by the tests. To be verified: whether the message of the broken file ends in `photo-previews-poison`; note what you see.
5. Remove: remove one ready photo and confirm.
   Expected: the photo leaves the list; its blobs are gone from `originals` and `previews` in Azurite.
6. Publish rule: when the gallery is published (F-18) the page is read-only; until then upload and remove work.

Result: **run on 2026-12-14 against Azurite, passed** (steps 2 to 5; step 1 and step 6 not run).
- Step 2: JPEG, PNG, WebP, a 25 MB JPEG and a small file uploaded with progress; the empty file was skipped with its notice; the HEIC file was not uploaded (not shown in the list). Azurite accepted the browser's cross-origin `PUT` from `http://localhost:3000` without a CORS rule.
- Step 3: the photos went Processing, then Ready, with a watermarked thumbnail.
- Step 4: `broken.jpg` ended Failed, "The file is not an image.", Remove only. Its message ended in `photo-previews-poison` (one message holding only `bookingId` and `photoId`); `photo-previews` was empty.
- Step 5: a ready photo was removed and stayed gone.
- Not run: step 1 (no queue) and step 6 (waits for F-18). The HEIC skip notice was confirmed afterwards (2026-12-14): a `.heic` file dropped on the drop area is skipped with the notice.
