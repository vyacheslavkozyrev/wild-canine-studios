# Manual checklist — Photo selection and final payment (F-19)

Two criteria need a person and real hardware: AC-047 (a phone) and AC-048 (the whole flow, locally in Stripe test mode). Neither needs Azure.

## Setup

- No new variable. The order uses `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SITE_URL` (F-16) and `GALLERY_COOKIE_SECRET` (F-18) from `source/apps/web/.env.local`.
- The order needs a published gallery (F-18): publish at `/admin/bookings/<id>/photos` first. The rest of the setup is that of F-17 and F-18: the Cosmos emulator, Azurite, `func start` in `source/apps/jobs`, then `stripe listen --events checkout.session.completed,refund.created,refund.updated,charge.refunded --forward-to localhost:3000/api/stripe/webhook`. Use test-mode keys only.
- Use a booking whose service includes a number of photos, with at least that many plus two Ready photos.

## Behaviours to look for

- **Refresh while finishing:** after the return from Stripe (`?payment=done`) and before the webhook is applied, the page shows the notice "Payment received. We are finishing your order, this takes a moment. This page updates by itself." and asks the server again every 3 seconds. The selection is drawn but cannot be changed meanwhile. The late-webhook line "Still here after a few minutes? Write to us." is part of the same notice from the start; it is not timed. Stop `stripe listen` before paying to see it, then start it again: the page changes to the paid state by itself (notice "Payment received. Thank you! Your selection is final. Downloads come next.").
- **Void or expired notice:** change the selection after an unpaid Checkout was started, or let the session expire. The page shows "Your earlier payment page is no longer valid because the selection changed or it expired. Use Pay to start a new one.", the selection is editable, and Pay builds a new total and a new session.
- **AC-026 clarification:** a payment that arrives for a session voided by a selection change is still applied, for the amount frozen with that session, and the page shows the frozen selection. D3's rule "an old session never marks paid" applies only to sessions that were never the order's (an unknown session, or one of another booking).
- **Zero balance:** when the included count covers the selection, the button is Confirm, not Pay; confirming takes no Stripe call and delivers at once.
- **Saved on each tick:** reload the page after ticking; the selection is as left.

## AC-047 [device] one thumb on a phone

Run the dev server with `npx next dev -H 0.0.0.0` in `source/apps/web` and open `http://<computer's address>:3000/en/gallery/<token>` on a phone about 390 px wide.

1. Unlock the gallery and tick photos with one thumb.
   Expected: every tick target is at least 44 px; ticking does not move the page or the grid.
2. Watch the counter and the summary while ticking up to the included count, then past it.
   Expected: the counter and the extras and total follow each tick; nothing jumps.
3. Open the order card and the sheet.
   Expected: the Pay button is reachable with the thumb, at least 44 px high, and the sheet closes with its button.
4. Repeat in Spanish (`/es/gallery/<token>`).
   Expected: the same layout, texts with "usted", nothing cut off.

Result: passed 2026-12-15 (user).

## AC-048 [device] local walkthrough in Stripe test mode

1. Select the included count plus one extra.
   Expected: the total is the price of one extra photo.
2. Press Pay and pay with the test card 4242 4242 4242 4242.
   Expected: the return page shows finishing, then Paid once the webhook arrives; the chosen photos are marked and the card says Paid.
3. Check the admin side.
   Expected: the booking is `delivered`, the photos are delivered, and the share owed appears at Referrals (when the booking has a referrer).
4. On a second booking, start Pay, then go back without paying and change the selection. Pay again.
   Expected: the old session is voided; the new one has the new total. Open the old Checkout page: it cannot be paid. Trigger a payment on the old session only if you can (the AC-026 clarification above).
5. Select only the included count and press Confirm.
   Expected: delivered at once, no Stripe page.

Result: passed 2026-12-15 (user: selection and payments look OK locally; the walkthrough found and fixed three defects: the unlock cookie did not reach the API, the tick error style, the Show more hover).
