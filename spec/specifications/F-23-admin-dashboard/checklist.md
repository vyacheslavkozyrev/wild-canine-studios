# Manual checklist — Admin dashboard (F-23)

One criterion needs a person: AC-039. It has not been run yet; the result line below is empty until someone fills it in.

## Setup

- The setup of F-17 to F-22: the Cosmos emulator, Azurite, test-mode Stripe keys, a few bookings in different states (a request, a confirmed session with a missing signature, a published gallery waiting for the client, a delivered booking with a paid balance, a submitted review, a referrer with a share and no payout). Reset the emulator and rerun `npm run seed -w @wcs/server` if you need a clean start.
- Run the web app: `npm run dev -w @wcs/web` in `source/` and sign in at `http://localhost:3000/admin`. For a phone, run `npx next dev -H 0.0.0.0` in `source/apps/web` and open `http://<computer's address>:3000/admin` on a phone about 390 px wide.
- No new variable and no job is needed. The dashboard only reads.
- The "Sessions" links open `/admin/sessions`, which is not built yet (it shows the "not available" page). The Photos and booking page links work.

## Local walkthrough

1. Open `/admin`.
   Expected: the greeting, Bookings by state with the 11 counts adding up to the number of bookings, and the ten panels in the order of the screens, then the "Go to" row.
2. Open Requests and Sessions-like pages and compare.
   Expected: the Requests count matches `/admin/bookings`; the Reviews count matches the badge on Reviews in the menu; Referral shares owed matches `/admin/referrals`.
3. Open the Stripe test-mode dashboard, Payments.
   Expected: deposits, balances, restoring fees and refunds for this month match the Payments panel (the panel counts succeeded payments only).
4. Pay a balance with the test card, then reload `/admin`.
   Expected: the booking leaves "Waiting for the client"; Payments and Referral shares owed rise.
5. Change a gallery's `closesAt` or `deleteAfter` to a date within 30 days in the emulator's Data Explorer (`http://localhost:1234`), reload.
   Expected: the gallery appears under Galleries closing or Photos being deleted.
6. Stop the emulator briefly and reload.
   Expected: the panels show "could not be read" with a code and Try again, and no figure is shown as if it were complete.

## AC-039 [device] the dashboard on a phone and a laptop

1. Open `/admin` on a phone about 390 px wide.
   Expected: the panels are in one column with no sideways scroll; the Bookings by state counts are readable; the status tags sit under the row text.
2. Tap each count, each client name and each "Go to" link.
   Expected: each target is at least 44 px high and easy to hit; each link opens the page it names.
3. Open `/admin` on a laptop (1280 px or wider).
   Expected: the panels sit in two columns; no sideways scroll; the Payments table fits its panel.
4. Compare the figures with the other pages and with Stripe (walkthrough steps 2 and 3).
   Expected: they agree.

Result: passed — the user reported "dashboard looks good" (2026-12-18)
