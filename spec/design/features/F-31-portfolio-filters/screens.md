# Screens — Portfolio filters managed in the admin area (F-31)

Stories: `spec/specifications/F-31-portfolio-filters/stories.md`. The new admin page `/admin/portfolio/filters` in the F-08 admin frame (English only), the changed F-10 admin screens (list, add form) and the public Portfolio page of F-10 with the filters read from the database. All screens on one page: `index.html`. The SVGs are generated from the F-10 screens by a script kept outside the repository; edits are made in the SVG files.

Desktop screens are 1280 px wide, phone screens 390 px. Blue dashed boxes are review notes, not part of the page. Photos and public frame are as in F-10 (`../F-10-portfolio/screens.md`).

## Screens

| # | File | Screen and state | Criteria shown |
|---|---|---|---|
| 01 | `01-desktop-filters.svg` | Desktop, `/admin/portfolio/filters`: list with names, usage counts, Move up/Move down, Rename, Remove; add form; "Order saved…" | AC-006, AC-007, AC-009 |
| 02 | `02-desktop-filters-refused.svg` | Desktop, remove refused ("Holiday is used by 3 photos…") and add refused (duplicate English name, empty Spanish name, focus on first wrong field) | AC-007, AC-010 |
| 03 | `03-desktop-filters-rename-failed.svg` | Desktop, rename open while saving (controls disabled) and "Couldn't save. Please try again." | AC-008, AC-009 |
| 04 | `04-desktop-filters-remove-confirm.svg` | Desktop, remove confirmation for an unused filter (Puppy Love; "Keep" has focus) | AC-010 |
| 05 | `05-desktop-filters-unavailable.svg` | Desktop, the filters can't be read | AC-011 |
| 06 | `06-desktop-portfolio-manage-filters.svg` | Desktop, `/admin/portfolio` with "Manage filters" beside "Add a photo"; filter names in the list | AC-006, AC-013 |
| 07 | `07-desktop-add-photo-filters.svg` | Desktop, `/admin/portfolio/new`: one checkbox per filter in the list, including a new one (Puppy Love, ticked) | AC-012, AC-014 |
| 08 | `08-desktop-portfolio-new-filter.svg` | Desktop, `/portfolio?filter=puppy-love`: five filters from the database, chosen one filled, no published photo yet | AC-015, AC-016, AC-017 |
| 09 | `09-phone-es-portfolio-new-filter.svg` | Phone, `/es/portfolio?filter=puppy-love`: Spanish names, wrapped row, chosen filter, two photos | AC-015, AC-016 |
| 10 | `10-phone-filters.svg` | Phone, `/admin/portfolio/filters`: filters as cards, each with Move, Rename and Remove, 44 px buttons | AC-006, AC-009 |

Criteria with no screen, because nothing is seen: AC-001 to AC-005 (rules in `core`, key generator, seed, repository and functions), AC-018 (public data shape). AC-019 (device) is checked on screens 01, 07, 08 and 09.

## Legend

As F-10 `screens.md` (admin frame, tables, buttons, messages, filter pills, review notes), plus:

- **Filter table:** header row sand; per row the English name (bold), the Spanish name, "Used by" ("9 photos", "1 photo", "Not used"), Move up / Move down pills, "Rename" and a red-outline "Remove".
- **Rename:** a panel under the row with both names and the note that the link key stays the same; Save and Cancel are disabled while saving.
- **Remove:** a dialog with "Keep" (focused) and a solid red "Remove"; a filter in use is refused on the page with a message, with no dialog.

## Open points for layout review

1. **Rename in a panel under the row** rather than editing in place in the table (keeps the table's columns stable).
2. **Remove is always offered**, and refused with a message when the filter is used; the alternative is a disabled button with the reason beside it.
3. **Empty filters stay in the public row** (D6), so a just-added filter shows "No photos here yet." until a photo is ticked.

## Usability review

| Finding | Severity | Screen | What changed |
|---|---|---|---|
| Both name fields of "Add a filter" were not marked as required | minor | 01, 02 | "Required" tag at the end of each label row, as F-10 marks "Optional" |
| The remove dialog was for Gotcha Day, which screen 01 shows as used by 1 photo, so the dialog contradicted the list ("No photo uses it") | major | 04 | Dialog now names Puppy Love, an unused filter |
| Phone cards: only the Holiday card had Remove, and it sat outside its card; the other cards had none | major | 10 | Every card has its own "Remove <name>" button inside it; a line says Gotcha Day and the add form follow below; note on the first card |
| Rename screen showed "Saving…" (disabled) and the failure message together, and the note said only Save is disabled | minor | 03 | Notes now describe two states: while saving everything is disabled; after a failure the buttons are active again |

### Open points for the user

1. **Add-photo form has no way to the filter list.** A photographer who needs a new filter while adding a photo must leave the form and lose typed text. Options: keep as is (F-31 stories say nothing about it); add a "Manage filters" link next to the Filters label that opens in a new tab (needs a story criterion).
2. **A refused remove ends with "Change those photos first." and no link.** Options: keep the exact text of AC-010; or add a link "Show these photos" to the photo list filtered by the filter (needs a new criterion, and the photo list has no filter today).

## Visual review

| Finding | Severity | Screen | What changed |
|---|---|---|---|
| The chosen chip "Amor de cachorros" had no visible label (text drawn 52 px below the chip, on the page background) | major | 09 | Label moved into the chip (y 456) |
| Photo grid drawn over the footer, and a stray "Photo 1" label above it | major | 09 | Grid moved up to y 504 (clear of the footer); stray label removed |
| Review notes and the "Gotcha Day..." line ran past the right edge of the 390 px canvas; the notes box also left the cream background | major | 10 | Lines wrapped inside the 354 px column, box and canvas made taller (1196 px), background extended |
| Review notes sat at the top edge, clipped, on the dark scrim; the scrim stopped short of the canvas bottom; an empty 1 px text element | major | 04 | Canvas cut to 604 px, scrim covers the page area only, notes moved to a cream strip under it, dialog recentred, empty element removed |
| Holiday row tint was drawn over the row text and washed it out (the row looked disabled, though only Remove is refused) | major | 02 | Tint and a 4 px red marker drawn under the row; all controls at full contrast; the message still names Holiday |
| "Move down" sat in the Move up column on the first row and so changed position row to row | minor | 01, 02, 03 | "Move down" kept at x 920 on every row (first row leaves the Move up slot empty) |
| Rename panel: title touched the field labels; Cancel and Saving buttons extended past the field's right edge | minor | 03 | Title, labels and fields respaced (panel 212 px high); buttons right-aligned with the Spanish field (x 1200) |

No findings on 05, 06, 07 and 08 (frame, grid, type scale and colour roles match F-10 and the legend). Rendered with headless Chrome and checked by eye after the edits; all SVGs pass `xmllint`.

### Open points for the user

1. **Gap in the Move column on the first and last rows.** Options: keep the empty slot so the buttons stay in fixed columns (as drawn); or right-align the Move buttons so a lone button sits against Rename.
2. **Screen 03 has a large empty area under the rename panel** because rows 3 and 4 and the add form are left out to show the state. Options: keep (as drawn); or draw the full list below the panel.
