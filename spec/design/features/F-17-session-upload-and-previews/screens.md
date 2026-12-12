## Screens — Session upload and watermarked previews (F-17)

Stories: `spec/specifications/F-17-session-upload-and-previews/stories.md`. The page is `/admin/bookings/<id>/photos` inside the F-08 frame (desktop 1280 px, English only), linked from the booking page (and from "Sessions" in the navigation). Screen 10 shows the 360 px phone layout.

## Screens

| # | File | Screen and state | Criteria shown |
|---|---|---|---|
| 01 | `01-photos-empty.svg` | Photos: empty session: Confirmed session, no photos: due date, included count, drop area | AC-001, AC-002, AC-034 |
| 02 | `02-photos-uploading.svg` | Photos: uploading: Progress per file, waiting, failed after 3 tries with Retry, summary line, paging | AC-011, AC-012, AC-016, AC-035 |
| 03 | `03-photos-states.svg` | Photos: every state: Counts per state, ready thumbnail, processing, failed (not an image / preview failed), removal failed | AC-030, AC-031, AC-032, AC-033, AC-039 |
| 04 | `04-photos-rejected-files.svg` | Photos: files skipped: Notice naming rejected files, the rest still upload | AC-009 |
| 05 | `05-photos-remove-confirm.svg` | Photos: confirm remove: Dialog naming the photo, cancel or confirm | AC-037, AC-038 |
| 06 | `06-photos-overdue.svg` | Photos: overdue: Due date passed, badge in words | AC-003 |
| 07 | `07-photos-not-available.svg` | Photos: not available: Booking not confirmed: reason, no upload | AC-004 |
| 08 | `08-photos-gallery-published.svg` | Photos: gallery published: Read-only: no upload, no Remove | AC-041 |
| 09 | `09-photos-previews-not-set-up.svg` | Photos: previews not set up: Notice, photos stay Processing | AC-047 |
| 10 | `10-photos-phone.svg` | Photos: phone width: 360 px, one column, 44 px controls | AC-036 |

Criteria with no screen, because nothing is seen: AC-005, AC-007, AC-008, AC-010, AC-013 to AC-015, AC-018 to AC-028, AC-040, AC-042 to AC-046. AC-006 is shown on every screen (texts from the admin message file). AC-017 (device) is checked on screens 02 and 03 with real files in Azure; AC-029 (device) on a real preview, which no wireframe can show.

## Legend

- **Frame:** the admin top bar and side navigation as F-08 and F-16 ("Sessions" current).
- **Pills:** green = good (ready, published), amber = working or waiting (uploading, processing, previews off), red = failed or overdue, sand = neutral. Every pill carries its word.
- **Buttons:** rust pill = main action; outlined = secondary; red outline = destructive; grey = disabled, with the reason beside it.
- **Banners:** amber = notice, red = refused action or error, green = confirmation.
- **Drop area:** dashed rust border, a "Choose files" button for keyboard and phone.
- **Thumbnails:** the watermarked preview (WCS stands for the watermark in the wireframe); "no preview" until ready.

## Open points for layout review

1. **Rows are paged** (20 at a time) so a session of 1000 photos stays fast; there is no thumbnail grid.
2. **Retry preview and Remove sit on the row** of a failed photo; there is no bulk action (AC-043).
3. **The page refreshes states by itself** every few seconds while any photo is working; a pending removal dialog is not reset.
4. **Phone is a single column** of cards; the phone is meant for checking progress, not for uploading a whole shoot.

## Usability review

| Finding | Severity | Screen | What changed |
|---|---|---|---|
| Uploading and waiting rows had no **Remove**, although each photo has one (AC-037) and a stuck upload would otherwise be a dead end | major | 02 | Added **Remove** to the uploading and waiting rows; shortened the progress bar to make room |
| The "was not removed" error named the photo but had no action next to it | major | 03 | Added **Remove** in the banner so the user can try again from the error |
| The empty state sent the user to a "Gallery step (next feature)", which is a project term and a screen that does not exist yet | minor | 01 | Reworded: "Once the photos are ready, you publish the gallery for the client." |
| The phone summary said "working"; the desktop says "processing" | minor | 10 | Now "processing" |

### Open points for the user

1. **Retry on a photo that is not an image (AC-033).** The story says every failed photo has **Retry**; the screens show only **Remove** for "The file is not an image", because retrying cannot help. Options: (a) keep as drawn and amend AC-033 to say Retry appears only when a retry can work; (b) draw Retry on every failed row.
2. **Stale upload after 24 hours (AC-016).** The story says the photo shows as failed and "the file must be sent again", but a browser cannot resend a file it no longer holds. Options: (a) the failed row offers only **Remove** and the user drops the file again; (b) change AC-012 and AC-016 so that **Retry** asks the user to choose the file again. No screen draws this state yet.

## Visual review

| Finding | Severity | Screen | What changed |
|---|---|---|---|
| The compact drop area ("Drop more photos or choose files") had the Choose files button drawn over the heading, which made it unreadable | blocker | 02, 03, 04, 06, 09 | Heading now sits at the left of the box, the button at the right edge (x 1016 to 1216), both centred vertically |
| The Dismiss link sat on the top border of the notice, and the notice had an empty strip at the bottom | major | 04 | Dismiss moved onto the title baseline; notice height 98 to 72; the summary line moved up to keep the gap |
| Remove button ran past the bottom edge of the card (cards 1 and 2) | major | 10 | Button moved up 12 px so it sits inside the card |
| Remove button on the third card was 4 px narrower and 4 px right of the other two | minor | 10 | Same x and width as the others |
| The Choose files button was 7 px below the hint line, tighter than the rest of the drop area | minor | 01 | Heading and hint moved up 14 px, button up 2 px; even gaps |

### Open points for the user

1. **Choose files button style.** The desktop drop area uses an outlined button, the phone (screen 10) a rust one, where the button is the main action on a phone. Options: (a) keep, because the phone has no drag and drop; (b) make both outlined; (c) make both rust.
