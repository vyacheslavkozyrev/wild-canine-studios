# Manual Checklist — Admin sign-in and admin frame (F-08)

Device criteria from `stories.md`. Fill in each **Result** line with `PASS` or `FAIL` (and a note on failure).

Automated run before this checklist (2026-12-06, `main` at `7bce6e5`): `source/scripts/task-check.sh` exit 0, `PASS — tests: 118 files, 3785 passed`.

Before AC-007, AC-022 and AC-039 (local runs):

- The Google OAuth client exists as `infra/README.md` "Admin sign-in" steps 1–4 say (consent screen "External" in "Testing", the studio account as the only test user, redirect URI `http://localhost:3000/api/auth/callback/google`).
- `source/apps/web/.env.local` holds the Cosmos DB values (`CLAUDE.md` Setup) and the five sign-in variables (runbook step 5): `ADMIN_EMAIL` = the studio's Google account, `AUTH_SECRET` = `openssl rand -base64 32`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `AUTH_URL` = `http://localhost:3000`.
- The Cosmos DB emulator is running and seeded: `docker run --rm --detach --name cosmos-emulator --publish 8081:8081 --publish 1234:1234 mcr.microsoft.com/cosmosdb/linux/azure-cosmos-emulator:vnext-preview`, then `(cd source && npm run seed -w @wcs/server)`.
- The site runs: `(cd source && npm run dev -w @wcs/web)`.

Run every command from the repository root.

---

## AC-007 — Local sign-in with the studio's account; another account is refused

1. In a private browser window, open http://localhost:3000/admin/content.
2. Observe the page you land on.
3. Click "Sign in with Google" and choose the studio's Google account (the `ADMIN_EMAIL` account).
4. Observe the page you land on and the top bar.
5. Click "Sign out" in the top bar.
6. Click "Sign in with Google" again and choose a different Google account (add it to the test users first if Google blocks it before the app does, or use any account Google lets through).
7. Check the terminal running `npm run dev` for the log lines of steps 3–6.

**Expected:**

- Step 2: the sign-in page `/admin/sign-in?returnTo=%2Fadmin%2Fcontent` with the studio name, a heading and one "Sign in with Google" button; no email or password field.
- Step 4: the Content page (`/admin/content`, the page first asked for) inside the admin frame; the top bar shows the account's Google name (not the email), "View site" and "Sign out".
- Step 5: the sign-in page with "You're signed out.".
- Step 6: back on the sign-in page with "This Google account can't sign in to the admin area." and the sign-in button; neither email address is shown anywhere on the page. (If Google itself refuses the account because it is not a test user, note it; the app's refusal is then checked by the automated AC-003 tests.)
- Step 7: no email address, Google profile, token, cookie or secret in the log; a refusal shows only its reason code.

**Result:** PASS — confirmed by the user 2026-12-06 (signed in to the admin area locally; asked to close the feature)

---

## AC-022 — Admin frame, menu and Content forms usable on a phone and a computer

Use a real phone (or the browser's device mode at 375 × 812 px) and a computer window of at least 1280 px, signed in as in AC-007.

1. On the phone, open http://localhost:3000/admin (on a real phone use the computer's LAN address, and add its `http://<lan-address>:3000/api/auth/callback/google` redirect URI and `AUTH_URL` if needed, or use device mode instead).
2. Tap "Menu"; then tap "Sessions"; then open the menu again and press Escape (device mode) or tap the dimmed page.
3. Open Content → Studio settings. Scroll the whole form; tap into each field and type.
4. Clear the email field, type `not-an-email`, and tap "Save".
5. Open Content → Page texts → About. Type a few lines into the English and Spanish text areas; switch each to "Preview" and back to "Write".
6. Open Content → Policies → Privacy; if a draft exists, open it, otherwise tap "New draft" and create one. Check the editor's footer (Save, "Publish…", "Discard draft", Back).
7. Repeat steps 1–6 in the computer window at 1280 px and at about 1100 px wide.

**Expected:**

- On every page: nothing scrolls or overflows sideways; every button, link, tab and menu entry is at least 44 × 44 px on the phone (check a few in the inspector); the amber focus outline shows when tabbing on the computer.
- Step 2: the menu opens over a dimmed page and closes on a link, Escape or a tap outside; the current section is marked.
- Step 3: each field has its visible label; the keyboard does not hide the field being typed in.
- Step 4: the email field shows its message and the error summary at the top; "Couldn't save"-type bands, when shown, sit above the save button.
- Step 5: the text areas are wide and tall enough to type comfortably; the preview looks like the public About page.
- Step 6: on the phone, Save and "Publish…" side by side, "Discard draft" full width below, Back last; on the computer, Back left and the actions right.
- Step 7: from 1024 px the side navigation is always shown and there is no "Menu" button.

**Result:** PASS — confirmed by the user 2026-12-06 after T026 (the vertical scroll was fixed: "ok, fixed")

---

## AC-039 — Publish a Privacy draft as reviewed; earlier version stays readable

Signed in as in AC-007, with the emulator seeded (Privacy at `v0.1`, published, under legal review).

1. Open http://localhost:3000/es/policies/privacy and note the version and the legal review banner.
2. Open http://localhost:3000/admin/content/policies/privacy. If a draft from AC-022 exists, discard it ("Discard draft" → "Discard").
3. Click "New draft"; keep the suggested version `v0.2`; create it.
4. In the draft editor, in the Spanish body, add a line such as `Texto de prueba F-08.`; switch to "Preview" to check it; click "Save" and wait for the saved message.
5. Click "Publish…", choose "Reviewed by the attorney", and click "Publish".
6. Open (or reload) http://localhost:3000/es/policies/privacy.
7. Open http://localhost:3000/api/policies/privacy/v0.1.
8. Back on http://localhost:3000/admin/content/policies/privacy, check the versions list.

**Expected:**

- Step 6: the Spanish Privacy page shows the added line and version `v0.2`, with no legal review banner.
- Step 7: JSON of version `v0.1` with its original text and status `retired`.
- Step 8: `v0.2` published, "Reviewed"; `v0.1` retired; newest first; "New draft" shown again.

Note: the emulator now holds `v0.2`. To return to the launch content, stop and restart the emulator container (its data is not persisted) and seed again.

**Result:** PASS — confirmed by the user 2026-12-06 (asked to close the feature)

---

## AC-048 — Sign-in on the deployed site

Needs the first deployment of F-03 (no Azure resources yet; expected from about 2026-12-08). The stories say "the develop environment"; the infrastructure has one environment, so read it as the deployed site (T023 note).

1. Follow `infra/README.md` "Admin sign-in" steps 3 and 6: add the site's redirect URI(s) to the Google client, set `auth-secret` and `auth-google-secret` in Key Vault, `param authGoogleId` in `infra/main.bicepparam`, and the `ADMIN_EMAIL` repository secret; deploy.
2. In a private window, open `https://<site>/admin` and sign in with the studio's Google account.
3. Sign out, then sign in with a different Google account.

**Expected:**

- Step 2: the dashboard opens with "Hello, Timofey" and the eight shortcuts.
- Step 3: the sign-in page with "This Google account can't sign in to the admin area."; no address shown.

**Result:** Deferred by the user until the first Azure deployment (expected 2026-12-08), as F-07 AC-030
