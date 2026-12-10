# Manual Checklist — Portfolio filters (F-31)

One entry per `[device]` criterion in `stories.md`. Fill in the result line after each check.

## [x] AC-019 — Add, use, rename, remove and reorder a filter without a restart

**Setup** (`CLAUDE.md` Setup): Cosmos DB emulator running in Docker, `source/apps/web/.env.local` filled in (emulator and admin sign-in values, and `PORTFOLIO_IMAGE_DIR` as an absolute path), launch content and photos seeded (`npm run seed -w @wcs/server`; the seed creates the four launch filters, with the Spanish names it seeds: Perros, Mascotas con personas, and the seeded names of Holiday and Gotcha Day), web app running (`npm run dev -w @wcs/web`, http://localhost:3000).

**Steps**

1. Open http://localhost:3000/admin and sign in with the admin Google account. Open `/admin/portfolio/filters`. Observe: the four launch filters are listed.
2. Add the filter "Puppy Love" with the Spanish name "Amor de cachorros". Observe: it is listed last.
3. Open a photo in the admin list (**Portfolio**), tick **Puppy Love** and save.
4. Without restarting the app, open `/portfolio?filter=puppy-love` and `/es/portfolio?filter=puppy-love`. Expected: the photo shows, and the filter row is in the page's language ("Puppy Love" and "Amor de cachorros").
5. Rename the filter in English (for example "Puppy Party"). Reload `/portfolio?filter=puppy-love`. Expected: the link still works and the row shows the new name.
6. Try removing the filter. Expected: refused while the photo uses it, and the page says how many photos use it.
7. Untick the filter on the photo and save. Remove the filter. Reload `/portfolio?filter=puppy-love`. Expected: All is shown.
8. On the filters page, press **Move up** or **Move down** to put a launch filter first. Reload `/portfolio`. Expected: the public row follows the new order.

**Expected result:** the new filter appears on the photo form and the public row with no restart and no deploy, its link survives a rename, a used filter cannot be removed, a removed filter's link shows All, and the public row follows the order.

**Result:** Pass  Date: 2026-12-09  Notes: confirmed by the user (local emulator re-seeded first: the filter list was missing from a database seeded before F-31)
