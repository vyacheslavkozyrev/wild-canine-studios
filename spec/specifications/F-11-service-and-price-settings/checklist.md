# Manual Checklist — Service and price settings (F-11)

One entry per `[device]` criterion in `stories.md`. Fill in the result line after each check.

## AC-024 — The new prices on the live site, with no restart

**Setup** (`CLAUDE.md` Setup): Cosmos DB emulator running in Docker, `source/apps/web/.env.local` filled in (emulator and admin sign-in values), launch content seeded (`npm run seed -w @wcs/server`), web app running (`npm run dev -w @wcs/web`, http://localhost:3000).

**Steps**

1. Open http://localhost:3000/admin and sign in with the admin Google account.
2. Open **Services** (`/admin/services`). Observe: Holiday mini, Gotcha Day, Standard in that order; Prices and delivery shows 20.00, 10.00, 7.
3. Click **Standard**. Change **Price** to `210.00` and click **Save**. Observe: "Saved. The site shows the change now."
4. Click **← Services**. In **Prices and delivery**, set **Deposit** to `25.00` and **Delivery time** to `6`, click **Save**. Observe: "Saved. The site shows the change now."
5. In the list, press **Move Standard up** twice. Observe: Standard is first, "Order saved. The site shows the change now."
6. Without restarting the app, open the public English services page (http://localhost:3000/en/services) and reload it.
   Expected: Standard is listed first at $210.00; the deposit shows $25.00; the delivery time shows 6 days.
7. Open the Spanish services page (http://localhost:3000/es/services) and reload it.
   Expected: the same as step 6, in Spanish.
8. Put the launch values back: Standard price `200.00`, deposit `20.00`, delivery time `7`, and move Standard down to the last place (order Holiday mini, Gotcha Day, Standard). Reload `/en/services` and confirm the launch values show again.

**Expected result:** steps 6 and 7 show the new price, deposit, delivery time and order with no restart and no deploy; step 8 restores the launch values.

**Result:** Pass / Fail: Pass  Date: 2026-12-07  Notes: confirmed by the user
