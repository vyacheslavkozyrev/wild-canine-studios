# Manual Checklist — Portfolio (F-10)

One entry per `[device]` criterion in `stories.md`. Fill in the result line after each check.

## [x] AC-017 — The larger view on a phone and a desktop, in both languages, with a screen reader

**Setup** (`CLAUDE.md` Setup): the local end-to-end setup of AC-036 (emulator, `.env.local` with `PORTFOLIO_IMAGE_DIR`, launch content and photos seeded, web app running), or the deployed develop site. A phone (or a phone-size browser window below 1024 px) and a desktop browser; VoiceOver, TalkBack or NVDA.

**Steps**

1. On the phone, open `/en/portfolio` and tap a photo. Observe: the larger view opens and the whole photo fits the screen without cropping.
2. Rotate to landscape and back. Expected: the photo still fits without cropping.
3. Tap **Next** and **Previous**. Expected: the neighbouring photos show, in the order of the list.
4. Repeat steps 1 to 3 on `/es/portfolio`.
5. On the desktop, open `/en/portfolio`, open a photo with the keyboard (Tab to it, Enter), then use the Next and Previous keys and the buttons, and close with Esc. Expected: focus stays inside the view, Esc closes it and focus returns to the photo.
6. Repeat step 5 on `/es/portfolio`.
7. With a screen reader on, open a photo. Expected: it announces a dialog, then the photo's description and its caption, in the page's language.

**Expected result:** the larger view fits in both orientations, works by touch and keyboard, and the screen reader announces the dialog, the description and the caption, in English and Spanish.

**Result:** Pass  Date: 2026-12-07  Notes: confirmed by the user

## [x] AC-036 — The local end-to-end: add, publish, filter, unpublish and delete without a restart

**Setup** (`CLAUDE.md` Setup): Cosmos DB emulator running in Docker, `source/apps/web/.env.local` filled in (emulator and admin sign-in values, and `PORTFOLIO_IMAGE_DIR` as an absolute path), launch content and photos seeded (`npm run seed -w @wcs/server`), web app running (`npm run dev -w @wcs/web`, http://localhost:3000). A real photo file on the computer.

**Steps**

1. Open http://localhost:3000/admin and sign in with the admin Google account. Open **Portfolio** (`/admin/portfolio`). Observe: the launch photos are listed.
2. Click **Add photo**, choose the real photo, write the description and the caption in English and Spanish, tick **Holiday** and save. Observe: the confirmation and the photo in the list as unpublished.
3. Publish it, mark it a best photo and press **Move up** until it is first. Observe: each change shows "The site shows the change now."
4. Without restarting the app, open http://localhost:3000/en/portfolio?filter=holiday and reload. Expected: the photo is listed, and its larger view shows the description and the caption.
5. Open http://localhost:3000/en (the home page) and reload. Expected: the photo is among the best photos.
6. Repeat steps 4 and 5 in Spanish (`/es/portfolio?filter=holiday`, `/es`). Expected: the Spanish description and caption.
7. In the admin list, unpublish the photo and reload `/en/portfolio?filter=holiday`. Expected: the photo is gone.
8. Delete the photo (**Delete photo**, then **Delete**). Observe: "Photo deleted. The site shows the change now." Open the photo's image address (copied before the delete, `/api/portfolio/images/<id>/web?v=<version>`). Expected: 404.
9. Check that the image folder holds no file for the deleted photo and no original of any photo.

**Expected result:** steps 4 to 6 show the photo with its description and caption with no restart and no deploy; step 7 removes it; step 8 answers 404.

**Result:** Pass  Date: 2026-12-07  Notes: confirmed by the user (after the add form layout and details-label fixes)

## AC-037 — The deployed develop site: two files, no storage address

**Blocked until the first Azure deployment** (project memory `azure-deployment-pending`; `infra/README.md` runbook). Check it after the deployment, with the web app's `PORTFOLIO_BLOB_ENDPOINT` set by `infra/`.

**Steps**

1. Sign in to the develop site's admin area and add a photo, publish it.
2. In the Azure portal open the storage account's `portfolio` container. Expected: the photo has two files only (web size and thumbnail); no original.
3. Open the public portfolio page of the develop site. Expected: the photo is shown.
4. Run `curl -i` on the photo's image address. Expected: `200` and `Cache-Control: public, max-age=31536000, immutable`.
5. Search the page source, the image and API responses and the web app's log for the storage account name, `blob.core.windows.net` and `sig=`. Expected: none found.

**Expected result:** two files in the container, the page shows the photo, `curl` answers 200 with the immutable header, and no storage address or SAS token appears anywhere.

**Result:** Deferred  Date: 2026-12-07  Notes: deferred by the user until the first Azure deployment blocked until the first Azure deployment
