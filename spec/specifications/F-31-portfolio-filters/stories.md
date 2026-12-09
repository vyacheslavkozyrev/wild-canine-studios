# User Stories — Portfolio filters managed in the admin area (F-31)

Feature entry: `spec/documents/features.md` → F-31
Requirements owned by this feature: the F-31 scope items listed in **Requirement Coverage**. It replaces the fixed filter list of F-10 (decision D4; owner, 2026-12-07).

Decisions from Specify (owner, 2026-12-08):

- **D1 — A filter is data.** A filter has a **key** (the link value of `?filter=<key>`), a name in English and a name in Spanish, and an order. The list lives in the database (content, `architecture.md` decision 30), is seeded once with the four launch filters, and changes without a deploy.
- **D2 — The key is generated once and never changes.** When a filter is added its key is made from the English name (lower case, accents removed, letters and digits joined by single hyphens, e.g. "Puppy Love" → `puppy-love`; `filter` when nothing is left; `-2`, `-3`… added until unique) and it stays when the filter is renamed or moved, so shared links keep working. The launch keys are `dogs`, `pets-with-people`, `holiday`, `gotcha-day`, so every stored photo and shared link stays valid.
- **D3 — Limits.** 1 to 12 filters; each name 1 to 40 characters after trimming, in both languages, unique within its language (case-insensitive). A photo still needs at least one filter (F-10 D4).
- **D4 — A used filter stays.** A filter that any photo (published or not) has cannot be removed; the page says how many photos use it. The last remaining filter cannot be removed.
- **D5 — One place.** `/admin/portfolio/filters`, linked from the portfolio list ("Manage filters"). Order is changed with "Move up" and "Move down" as in F-10 D3.
- **D6 — Public row shows the whole list.** The public page's filter row is "All" plus every filter in order, named in the page's language, as today (an empty filter shows "No photos here yet.", F-10 AC-012). Filter names no longer live in the message files.

## Out of Scope

- Changing a filter's key, or typing one.
- Merging filters, or moving every photo of a removed filter to another one (remove is refused while used; the photographer re-filters the photos first).
- Hiding a filter from the public row without removing it.
- Bulk editing the filters of several photos at once.
- Filters for anything other than portfolio photos (gallery, reviews).
- Concurrency control between two open editors: the last save wins (one photographer).
- A Spanish admin interface (F-08 D3).

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-31 AC-003`).

### US-001: The filter list as data

**As a** developer
**I want to** hold the filters as validated content with rules in `core`
**So that** every part of the site reads one list and the rules are tested in one place

**Requirements:** F-31 launch filters as initial data; the list read from the database; D1, D2, D3

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: `core` has a portfolio-filter schema (key, English name, Spanish name) and a filter-list schema with an order. Table test: an empty or whitespace-only name in either language, a name over 40 characters, a duplicate name within a language (case-insensitive), a duplicate key, an empty list and a list of 13 are refused with the field's path and a code, never the value; a list of 1 and a list of 12 are accepted.
- [ ] AC-002 `[auto]`: `core` exports the key generator of D2. Table test: "Puppy Love" → `puppy-love`; "  Café  Día!! " → `cafe-dia`; "Dogs" with `dogs` taken → `dogs-2`, then `dogs-3`; a name with only symbols → `filter` (then `filter-2`); a Spanish and an English name never decide the key (only English).
- [ ] AC-003 `[auto]`: The portfolio photo schema no longer lists the four filters as a fixed set: a photo's filters are one or more distinct keys. `core` exports a check of a photo's filters against the current list (every key exists; at least one) and the F-10 selections (public selection by filter, best photos) take the filter key as before. Table test with a key that is not in the list, a duplicate key and no key.
- [ ] AC-004 `[auto]`: The seed script creates the filter list with Dogs / Perros, Pets with People / Mascotas con personas, Holiday / Fiestas, Gotcha Day / Día de adopción, keys as in D2, only when no list exists, and never overwrites a list that exists; running it again changes nothing. The six launch photos keep their Dogs filter.
- [ ] AC-005 `[auto]`: A repository for the filter list (in-memory and Cosmos DB, same contract tests) and server read and change functions: read the list; save a changed list. Only the change function calls the repository; presentation code and route handlers call the functions, not the repository.

---

### US-002: Managing the filters in the admin area

**As a** photographer
**I want to** add, rename, reorder and remove my portfolio filters
**So that** the portfolio's categories follow my work without asking for a deploy

**Requirements:** F-31 add, rename (English and Spanish), reorder and remove filters; a used filter cannot be removed; D2, D3, D4, D5

#### Acceptance Criteria

- [ ] AC-006 `[auto]`: `/admin/portfolio/filters` (signed-in admin only, as the other admin pages) lists the filters in order with their English and Spanish names, the number of photos that use each ("3 photos", "1 photo", "Not used") and, for each, "Move up", "Move down", a rename form and "Remove". `/admin/portfolio` has a "Manage filters" link to it. All labels come from `admin.en.json`.
- [ ] AC-007 `[auto]`: "Add a filter" has English name and Spanish name fields, each with a visible label naming its language. Saving calls the change function with the current time and a new filter with a key by D2 at the end of the list; on success the page shows "Filter added. The site shows it now." and the new filter in the list. A refused value (AC-001) is shown next to its field as in F-11 AC-009 (`aria-invalid`, `aria-describedby`, focus on the first wrong field, typed texts kept); adding a 13th filter is refused with "You can have up to 12 filters." and nothing is stored.
- [ ] AC-008 `[auto]`: Renaming a filter (English, Spanish or both) keeps its key, its order and its photos; the same checks as AC-007 apply (empty, too long, duplicate within a language); on success "Saved. The site shows the change now.". A failure to save shows "Couldn't save. Please try again." with the typed values kept, and the button is disabled and says "Saving…" meanwhile.
- [ ] AC-009 `[auto]`: "Move up" and "Move down" have names that include the filter's English name; the first row has no "Move up" and the last no "Move down". Pressing one swaps the filter with its neighbour, saves the order, shows "Order saved. The site shows the change now.", keeps focus on the moved row's button, and while saving every Move button is inactive (`aria-disabled="true"`). A failed save puts the list back and shows "Couldn't save the order. Please try again."; a list that is not exactly the stored keys is refused (`invalid_order`) and nothing is stored.
- [ ] AC-010 `[auto]`: "Remove" asks for confirmation naming the filter ("Remove the filter Holiday?"); on confirm an unused filter is removed and "Filter removed." is shown. A filter used by at least one photo (published or not) is refused with `filter_in_use` and the text "Holiday is used by 2 photos. Change those photos first."; the last remaining filter is refused with "You need at least one filter."; nothing is stored in either case. Cancel changes nothing.
- [ ] AC-011 `[auto]`: When the list can't be read the page shows "Couldn't load the filters. Please try again." and no filter data; every change revalidates the portfolio page, the admin photo forms and the home page, so no restart is needed.

---

### US-003: The photo forms use the managed list

**As a** photographer
**I want to** pick from my current filters when I add or edit a photo
**So that** a new filter can be used at once

**Requirements:** F-31 the photo forms read the list from the database; D3, D4

#### Acceptance Criteria

- [ ] AC-012 `[auto]`: The add form (`/admin/portfolio/new`) and the edit form (`/admin/portfolio/<id>`) show one checkbox per filter in the list's order, labelled with its English name (the admin is English only), instead of the four fixed ones; the edit form ticks the photo's current filters. The F-10 checks stay: no filter ticked is refused with "Choose at least one filter.", and a key that is not in the list at save time (a filter removed in another tab) is refused with the same message, the typed values kept.
- [ ] AC-013 `[auto]`: The admin photo list (F-10 AC-018) shows each photo's filters by their English names from the list.
- [ ] AC-014 `[auto]`: A photo saved with a filter added a moment ago is accepted; the filter list is read from the database at each save, not cached in the form.

---

### US-004: The public portfolio uses the managed list

**As a** visitor
**I want to** see the portfolio filters the photographer chose, in my language
**So that** I can find the kind of photos I want

**Requirements:** F-31 the public filter links read the list from the database; D2, D6

#### Acceptance Criteria

- [ ] AC-015 `[auto]`: `/portfolio` and `/es/portfolio` show the row of filter links "All" plus every filter in order, named from the database in the page's language (English names on `/portfolio`, Spanish on `/es/portfolio`); the four filter names are gone from `en.json` and `es.json` (the two files keep the same keys). Each link is a real link (`href="?filter=<key>"`).
- [ ] AC-016 `[auto]`: `?filter=<key>` shows only the published photos having that key, in order, and marks the chosen link `aria-current="page"`; a missing key or a key not in the list (a removed or mistyped one) shows All. Table test with the four launch keys, a filter added by the photographer, a removed key, an unknown key. A photo with two filters shows under both.
- [ ] AC-017 `[auto]`: A filter with no published photos is still in the row and shows "No photos here yet." with a link to All (F-10 AC-012). Renaming a filter changes the row's text on the next request and leaves every `?filter=` link working; reordering changes the row's order.
- [ ] AC-018 `[auto]`: The public portfolio API and the photo data in pages expose filters as key and name in the requested language only; they hold no other filter-list data, no photo counts and no admin fields. The larger view's Previous and Next still move through the current filter's photos (F-10 AC-016).

---

### US-005: Checking it for real

**As a** photographer
**I want to** change my filters and see them on the site
**So that** I'm sure it works without a deploy

**Requirements:** F-31 without a deploy

#### Acceptance Criteria

- [ ] AC-019 `[device]`: With the emulator seeded and the web app running (`CLAUDE.md` Setup), signed in as the admin: open `/admin/portfolio/filters`; add "Puppy Love" / "Amor de cachorros"; open a photo and tick it; open `/portfolio?filter=puppy-love` and `/es/portfolio?filter=puppy-love` without restarting: the photo shows and the row is in the right language. Rename the filter in English: the link still works. Try removing it: refused while the photo uses it. Untick it on the photo, remove it, and reload the old link: All is shown. Move a filter first: the public row follows.

---

## Requirement Coverage

| Requirement | Covered by |
|---|---|
| F-31: the photographer adds filters without a deploy | AC-002, AC-007, AC-014, AC-019 |
| F-31: renames filters (English and Spanish) | AC-001, AC-008, AC-017, AC-019 |
| F-31: reorders filters | AC-009, AC-017, AC-019 |
| F-31: removes filters | AC-010, AC-019 |
| F-31: the four launch filters are the initial data | AC-004, AC-015 |
| F-31: the photo forms read the list from the database | AC-003, AC-005, AC-012, AC-013, AC-014 |
| F-31: the public filter links read the list from the database | AC-005, AC-015, AC-016, AC-017, AC-018 |
| F-31: a filter still used by a photo cannot be removed | AC-010 |
| F-31: replaces the fixed filter list of F-10 | AC-003, AC-004, AC-011, AC-015 |
