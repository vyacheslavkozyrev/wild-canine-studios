# Manual checklist — Holiday mini sessions (F-12)

Before starting: stop the dev server, delete `source/apps/web/.next`, start it again (`npm run dev -w @wcs/web` from `source/`). A stale server showed label keys instead of text.

## AC-025 [device]: a holiday date with two windows added in the admin appears on the real site

Setup: Cosmos DB emulator running and seeded, web app running (`CLAUDE.md` Setup), signed in as the admin.

1. Open `/admin/holidays` and choose "Add a holiday date".
2. Enter date Dec 12, 2026 and delivery date Dec 19, 2026. In the first window enter start 10:00, end 10:30. Choose "Add a window" and enter start 11:00, end 11:45. Leave "Published" unticked. Check the preview reads "2 sessions" with "30 minutes" and "45 minutes" on the windows. Save.
   Expected: "Holiday date added." and two free sessions, 10:00 AM – 10:30 AM and 11:00 AM – 11:45 AM.
3. Open the public home page (`/`). Expected: no "Holiday mini sessions" band.
4. Back on the date page, tick "Published" and save. Expected: "Saved."
5. Reload (no restart) the home and services pages in English (`/`, `/services`) and Spanish (`/es`, `/es/services`).
   Expected: on each, the band shows the date, both windows ("10:00–10:30, 11:00–11:45") and the delivery date in that page's language, with a "Book a holiday mini" link.
6. On the date page, press "Close" on the 10:00 AM session. Expected: "Slot closed." and its state reads "Closed".
7. Remove the second window (11:00–11:45) with its "Remove" button and save. Expected: "Saved." and one session left (10:00 AM – 10:30 AM, still Closed, since it was saved unchanged).
8. Untick "Published", save, and reload the four public pages. Expected: the band is gone and the rest of each page is unchanged.
9. Delete the test date ("Delete this date", then "Delete"). Expected: back on the list with "Holiday date deleted."

Result: pass    Date: 2026-12-08    Notes: reported by the user

## Admin Holiday dates list shows text, not label keys

Setup: dev server restarted and `.next` deleted (see top), signed in as the admin, at least one holiday date exists (add one as in AC-025 steps 1-2 if needed).

1. Open `/admin/holidays`.
2. Read the page heading, the "Add a holiday date" link, each row's date, windows, delivery date, "Published" or "Draft" and the free, held, booked and closed counts.
   Expected: every label is readable English text; no dotted keys (such as `holidays.list.…`) and no `MISSING_MESSAGE` anywhere. Open the browser console and check there are no missing-message errors.
3. Open a date page and the add page (`/admin/holidays/new`) and repeat the check for labels, buttons and messages.

Result: pass    Date: 2026-12-08    Notes: reported by the user

## Public holiday band styling matches screens 10-12

Setup: a published upcoming date with two windows (AC-025 steps 1-4), screens open from `spec/design/features/F-12-*/` (10 home, 11 services, 12 phone/other layout as drawn).

1. Open `/` and `/services` at desktop width (1280 px or wider), then at about 390 px width (phone), in English and Spanish.
2. Compare the band to screens 10-12 by eye: placement (home: between the intro and "Our work"; services: above the Holiday mini service), heading, date list with each date's windows, "Photos delivered by …" line, and the "Book a holiday mini" button, plus colours, fonts, spacing and radius.
   Expected: layout and look match the screens. Known accepted differences: no eyebrow, no "Holiday minis are back" heading and no price line (T012). The text does not overflow or clip on the phone, the button is at least 44 px high, and the keyboard focus outline is visible.
3. Note any other difference.

Result: pass    Date: 2026-12-08    Notes: reported by the user
