# Manual checklist — Admin sessions (F-34)

One criterion needs a person: AC-024. It has not been run yet; the result line below is empty until someone fills it in.

## Setup

- The setup of F-16 and F-17: the Cosmos emulator, test-mode Stripe keys with `stripe listen`, and a few bookings in different states (a request, an approved booking waiting for the deposit, a confirmed session, a declined booking, a booking with no agreed time). Reset the emulator and rerun `npm run seed -w @wcs/server` if you need a clean start.
- Run the web app: `npm run dev -w @wcs/web` in `source/` and sign in at `http://localhost:3000/admin`. For a phone, run `npx next dev -H 0.0.0.0` in `source/apps/web` and open `http://<computer's address>:3000/admin/sessions` on a phone about 390 px wide.
- No new variable and no job is needed. The page only reads.

## Local walkthrough

1. Open `/admin/sessions`.
   Expected: the current month in Chicago time, its sessions grouped by day, each row with time, client, pets, service and a state tag; "Times are Chicago time." under the title.
2. Approve a request on its page at `/admin/bookings`, then reload Sessions (go to the month of its agreed time).
   Expected: the booking appears as "Deposit not paid".
3. Pay the deposit with the Stripe test card, then reload.
   Expected: the same booking shows "Confirmed".
4. Click Photos on that row.
   Expected: the Photos page of the booking opens, with Sessions highlighted in the menu and a back link to Sessions.
5. Use Previous, Next and Today.
   Expected: the address changes to `?month=YYYY-MM`; Today shows only when not on the current month; an empty month shows the empty notice. Try `?month=nonsense`: the current month shows.
6. Compare with Requests for the same bookings.
   Expected: declined, cancelled and time-less bookings are not on Sessions; names, pets, services and times match.
7. Stop the emulator briefly and reload.
   Expected: the error notice with a code and Try again, and no list.
8. Open a booking's request page.
   Expected: Photos is an outlined button wherever the link was shown before.

## AC-024 [device] Sessions on a phone and a laptop

1. Open `/admin/sessions` on a phone about 390 px wide.
   Expected: no sideways scroll; the rows are stacked.
2. Tap Previous, Next, Today, each Request link and each Photos button.
   Expected: each target is at least 44 px high and easy to hit; each opens the page it names.
3. Open the page on a laptop (1280 px or wider).
   Expected: the page reads comfortably, with no sideways scroll.
4. Compare the rows with the Requests page for the same bookings (walkthrough step 6).
   Expected: they agree.

Result: not run. The user closed the feature on 2026-12-19 without the phone and laptop check; run it when convenient.
