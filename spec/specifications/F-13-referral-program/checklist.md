# Manual checklist — Referral program (F-13)

## AC-023 [device]

Setup: Cosmos DB emulator running and seeded, web app running (`CLAUDE.md` Setup), signed in as the admin.

1. Open `/admin/referrals`, click "Add a referrer". Enter name "Test Groomer", any contact, code `groomer-10`, share 10, Active ticked. Save.
   Expected: the page opens `/admin/referrals/<id>` with "Referrer added."; the code reads `GROOMER-10`; earned, paid and owed read $0.00.
2. Go back to "Referrals" and add a second referrer with code `Groomer-10` (other case).
   Expected: the duplicate-code error next to the code field, focus on it, typed values kept, nothing saved, and the message does not say whose code it is.
3. In the "Discount rate" form on `/admin/referrals`, set 15 and save; then set 10 and save.
   Expected: "Saved. New requests get the new rate." each time.
4. Set the rate to 60 and save.
   Expected: "Enter a whole percent from 0 to 50." next to the field; nothing saved.
5. Open the first referrer, untick "Active" and save, then tick it again and save.
   Expected: the note about a turned-off code shows when unticked; "Saved." each time.
6. Reload `/admin/referrals` and the referrer page.
   Expected: rate 10, code `GROOMER-10`, share 10 and Active are still shown. The "Record a payout" form is replaced by "Nothing is owed." (record no payout).
7. The photographer confirms the Referrals section reads clearly.
8. Delete the test data from the emulator.

Result: pass  Notes: label keys showed on the referrer page; fixed in 17db655.
