# Manual checklist — Booking approval and deposit (F-16)

Setup for both criteria: Docker running with the Cosmos emulator, `.env.local` filled as in `CLAUDE.md` Setup, plus the Stripe variables below. Use a Stripe account in **test mode** only, and never commit any key.

```
docker run --rm --detach --name cosmos-emulator --publish 8081:8081 --publish 1234:1234 mcr.microsoft.com/cosmosdb/linux/azure-cosmos-emulator:vnext-preview
(cd source && npm run seed -w @wcs/server)
(cd source && npm run dev -w @wcs/web)
stripe listen --events checkout.session.completed,refund.created,refund.updated,charge.refunded --forward-to localhost:3000/api/stripe/webhook   # prints the signing secret of the session (starts with whsec_)
(cd source && npm run build) && (cd source/apps/jobs && func start)   # for the expiry steps
```

In `source/apps/web/.env.local` set `STRIPE_SECRET_KEY` (the test-mode secret key, `sk_test_...`), `STRIPE_WEBHOOK_SECRET` (the signing secret that `stripe listen` printed; restart the web app after changing it) and `SITE_URL=http://localhost:3000`. The studio-settings site address (Content → Studio) accepts only `https://` addresses, so locally the pay link in the email starts with that address (the seeded `https://wildcaninestudios.com`): keep the `/pay/<token>` part (or `/es/pay/<token>`) and replace the origin with `http://localhost:3000`. The pay link is only ever sent by email (the admin never shows it), so AC-041 needs `EMAIL_CONNECTION` and a verified email domain; email delivery is still open (see the F-15 checklist).

For the phone steps open `http://<computer-ip>:3000` on the phone (same network), or use the browser's device mode; the admin area needs the Google sign-in to work from that address.

## AC-041 [device]

1. Submit a booking request at `/book`, then sign in at `/admin` and open Bookings and the request.
   Expected: the request is listed as pending with its release status.
2. Approve it with the agreed time.
   Expected: the booking is Approved, awaiting deposit; the client gets the pay link by email. If the mail is lost, **Resend pay link** on the request page sends a new link and the old one stops working.
3. Open the pay link and pay with the test card 4242 4242 4242 4242 (any future expiry, any CVC, any postal code).
   Expected: the Stripe test checkout completes and the return page says "We are confirming your payment" and, after a few seconds, the booking is confirmed. `stripe listen` shows `checkout.session.completed` answered 200.
4. Reload the request page in admin.
   Expected: the booking is Confirmed; the payments table shows a Deposit of $20.00 as Paid; both the client and the studio receive an email.
5. Cancel the booking as the studio.
   Expected: the booking is Cancelled by the studio; the Stripe dashboard (test mode, Payments) shows a $20.00 refund; the payments table shows a Refund row that turns Paid (after `refund.created` or `refund.updated` reaches the webhook); the client gets the cancellation email.
6. Expired link: the deposit wait (`depositWaitHours`, 48 by default) has no field in the admin, so approve another request, then in the Data Explorer (`http://localhost:1234`, container `bookings`) set that booking's `depositDeadline` to a past time. The request page then says the deadline has passed. Keep `func start` running until the next full hour: the `expire-deposits` timer runs hourly, at minute 0.
   Expected: the booking is declined as expired and the client gets the declined email; opening the old pay link shows the closed page.
7. Late deposit: approve a third request and open its pay link to reach the Stripe Checkout page; leave that tab open. Set its `depositDeadline` to a past time as in step 6 and wait for the job to run. Then pay in the open tab.
   Expected: the booking stays declined and the payment is refunded; the Stripe dashboard shows the refund.

Result: Not yet run.

## AC-042 [device]

Do the steps once in English; do the client pay pages also at `/es`.

1. Open the admin Bookings list and a request's detail.
   Expected: readable, no sideways scrolling, buttons easy to hit with a thumb.
2. Open the approve dialog and the cancel dialogs (studio and client).
   Expected: every label is visible, the confirm and close buttons are reachable, the refusal messages are readable.
3. Open the client pay page, the return page after paying ("We are confirming your payment") and the cancelled return page ("Payment not completed"), in English and in Spanish (`/es/...`).
   Expected: texts are in the page language, nothing is cut off, and the pay button is easy to tap.

Result: Not yet run.

## After deploying F-16 to a database seeded earlier

- The seed never overwrites an edit. Re-save the `booking-declined`, `booking-cancelled-by-studio` and `booking-cancelled-by-client` texts at Content → Emails (or reset the emulator and rerun the seed).
- The owner sets up Stripe: the two Key Vault secrets `stripe-secret-key` and `stripe-webhook-secret`, and the webhook endpoint `https://<domain>/api/stripe/webhook` with the events `checkout.session.completed`, `refund.created`, `refund.updated` and `charge.refunded` (`infra/README.md`, section Stripe).
- `SITE_URL` and the studio-settings site URL must name the same origin.
