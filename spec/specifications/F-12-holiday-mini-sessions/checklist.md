# Manual checklist — Holiday mini sessions (F-12)

## AC-025 [device]: a holiday date added in the admin appears on the real site

Setup: Cosmos DB emulator running and seeded, web app running (`CLAUDE.md` Setup), signed in as the admin.

1. Open `/admin/holidays` and choose "Add a holiday date".
2. Enter date Dec 12, 2026, start 10:00, end 14:00, delivery date Dec 19, 2026. Leave "Published" unticked. Save.
   Expected: "Holiday date added." and 12 free slots from 10:00 to 13:40.
3. Open the public home page (`/`). Expected: no "Holiday mini sessions" band.
4. Back on the date page, tick "Published" and save. Expected: "Saved."
5. Reload (no restart) the home page and the services page in English (`/`, `/services`) and Spanish (`/es`, `/es/services`).
   Expected: on each, the band shows the date, the time range and the delivery date in that page's language, with a "Book a holiday mini" link.
6. On the date page, press "Close" on one slot (for example 10:20 AM). Expected: "Slot closed." and its state reads "Closed".
7. Untick "Published", save, and reload the four public pages. Expected: the band is gone and the rest of each page is unchanged.
8. Delete the test date ("Delete this date", then "Delete"). Expected: back on the list with "Holiday date deleted."

Result: pass / fail ____    Date: ____    Notes: ____
