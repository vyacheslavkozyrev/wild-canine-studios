# Manual Checklist — Email service (F-09)

One entry per `[device]` criterion in `stories.md`. Fill in the result line after each check.

## AC-031 — The email editor on a phone-width and a desktop window

**Setup** (`CLAUDE.md` Setup): Cosmos DB emulator running in Docker, `source/apps/web/.env.local` filled in (emulator and admin sign-in values), launch content seeded (`npm run seed -w @wcs/server`; rerun it on a database seeded before F-09, so the 15 email templates exist), web app running (`npm run dev -w @wcs/web`, http://localhost:3000). `EMAIL_CONNECTION` is not needed. Check with the photographer.

**Steps**

1. On a desktop window (1280 px or wider) open http://localhost:3000/admin, sign in, and open **Content → Emails** (`/admin/content/emails`). Observe: the list of emails.
2. Open `booking-received`. Observe: the English and Spanish subject and body are side by side, every field has a visible label, and **Preview**, **Save** and **Send a test to the studio inbox** are shown.
3. Press Tab from the first field. Expected: the focus moves through every field and action in a sensible order, with a visible focus outline, and each action can be activated with Enter or Space.
4. Click **Preview**. Expected: the preview opens with the subject and the email as it will look, readable in both languages.
5. Narrow the window to phone width (about 390 px, or use the phone itself) and reload the page.
   Expected: the two languages stack one above the other, no field or action is cut off or needs sideways scrolling, and buttons are easy to tap (at least 44 px).
6. On the narrow window click **Preview** again.
   Expected: the preview is readable without sideways scrolling.

**Expected result:** the editor is usable on both widths: stacked languages on the narrow screen, visible labels, keyboard-reachable actions, readable preview.

**Result:** Pass. Date: 2026-12-10. Notes: confirmed by the user; the first run showed the list error because the email templates were not yet seeded, fixed by rerunning the seed.

## AC-032 — A real inbox through the verified domain

**Moved to F-32 on 2026-12-10** (its checklist, after AC-012): it needs the deployed site and the verified email domain. Not run in F-09.

**Depends on:** F-32 (the email domain verified and linked, the deployed `web` app). Locally the same check needs a real connection string in `.env.local` and is optional.

**Setup:** the domain verified and linked ([`infra/README.md`](../../../infra/README.md) "DNS records" and "Email sending"); the Key Vault secret `email-connection` holds the real connection string and the `web` app has picked it up; a test send always goes to the studio inbox (the studio email in the studio settings), so the check is made in that inbox; if it is not a Gmail inbox, ask the photographer to forward the message, or to open "Show original" for you.

**Steps**

1. On the live site open `/admin`, sign in, open **Content → Emails** and open `booking-received`.
2. Click **Send a test to the studio inbox**. Observe: "Test sent to the studio inbox."
3. Open the message in the studio inbox.
   Expected: it arrived in the inbox, not in spam, with `[Test] ` before the subject, from "Wild Canine Studios <info@wildcaninestudios.com>".
4. In Gmail open the menu → **Show original**.
   Expected: SPF and DKIM both show PASS.
5. Check the Spanish copy of the template (in the editor, the Spanish preview).
   Expected: it reads correctly, in "usted".
6. Reply to the message.
   Expected: the reply reaches the studio inbox.
7. Back in the editor open `new-booking-request` and click **Send a test to the studio inbox**.
   Expected: the message arrives in the studio inbox.

**Expected result:** the first test arrives in the studio inbox, not in spam, from the studio address, with SPF and DKIM passed, correct Spanish, and a reply that reaches the studio; the second also arrives in the studio inbox.

**Result:** Pass / Fail:  Date:  Notes:
