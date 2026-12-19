# User Stories — Admin Sessions (F-34)

Feature entry: `spec/documents/features.md` → F-34
Requirements owned by this feature: the F-34 scope items (see Requirement Coverage). Replaces the "not available yet" page of the Sessions section (F-08); its Photos pages are F-17; the dashboard links to it (F-23).

## Decisions (Specify, 2026-12-18)

- **D1 What a session is (owner, 2026-12-18):** a booking whose status is `awaiting_deposit` (approved, deposit not paid yet, tagged "Deposit not paid") or `confirmed` (deposit paid, tagged "Confirmed"), with its agreed time. A booking that has moved on (in editing, gallery open, delivered, closed) leaves the page; it is reached from Requests. Requested, declined, cancelled and expired bookings are not sessions.
- **D2 Layout (owner, 2026-12-18):** an agenda list grouped by day, one month at a time, not a month grid. The same layout on every width. The owner called the section a calendar; a month grid and a holiday-date overlay were offered and declined.
- **D3 Months:** the month is in the address as `?month=YYYY-MM`; without it, or with a value that is not a month between 2020-01 and 2099-12, the page shows the current month (America/Chicago). Previous month, next month and Today links; a month with no sessions says so. Months in the past stay reachable, because a shoot whose day has passed may still be confirmed.
- **D4 Row:** time (Chicago time), client name, pet names, service name, state tag. The row opens the booking's Photos page; a second link opens the request. Names only: no email, address, signature, release choice or token, and logs hold counts and codes only (CLAUDE.md privacy rule).
- **D5 Photos button (owner, 2026-12-18):** on the request detail page the "Photos" text link becomes a button with the same destination. It is shown wherever the link is shown today.
- **D6 One read:** a read function in `server` (the only caller of the repositories for this page, architecture decision 30) returns the month's sessions; `core` picks the sessions and groups them by Chicago day, with the current time and the month passed in. Nothing is stored or written; no new variable and no job.
- **D7 Studio sessions:** none yet (F-24). Every session is on location.

## Out of Scope

- A month grid, a week view or a drag-and-drop schedule; changing a session's time or state from this page (that is on the request page).
- Marking the holiday mini dates on the page (Holiday dates keeps them); a calendar export or sync (F-28).
- Filters (by state, by missing signature, by delivery due); the dashboard's per-state counts keep linking to Requests.
- Studio sessions (F-24), cancellation and rescheduling by the client (F-25).
- Showing bookings that have moved past `confirmed` (reached from Requests).

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-34 AC-003`).

### US-001: See which bookings are sessions

**As a** photographer
**I want to** have the approved bookings gathered in one place
**So that** I know what is scheduled and whether each deposit is paid

**Requirements:** F-34 scope (session = approved booking)

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: A booking with the status `confirmed` and an agreed time is a session, tagged "Confirmed".
- [ ] AC-002 `[auto]`: A booking with the status `awaiting_deposit` and an agreed time is a session, tagged "Deposit not paid".
- [ ] AC-003 `[auto]`: Bookings with any other status (requested, declined, cancelled by the client or the studio, in editing, gallery open, delivered, closed, expired) are not sessions, whatever their agreed time.
- [ ] AC-004 `[auto]`: A booking with no agreed time is left out, not shown with an empty date.
- [ ] AC-005 `[auto]`: A holiday mini booking is a session at the start of its slot, like any other booking.

---

### US-002: See the sessions of a month by day

**As a** photographer
**I want to** read the sessions of a month as a list by day
**So that** I see what is coming and plan my days

**Requirements:** F-34 scope (calendar of scheduled sessions)

#### Acceptance Criteria

- [ ] AC-006 `[auto]`: The sessions are grouped by Chicago calendar day, days in order, and sessions of one day in order of time; a session at 23:30 Chicago time is on that day, not the next day in UTC.
- [ ] AC-007 `[auto]`: Only the sessions of the shown month appear: one at 00:00 on the first day is in, one at 23:59 on the last day is in, and one a minute later is not (America/Chicago, including the daylight saving changes).
- [ ] AC-008 `[auto]`: Each day heading shows the weekday and the date, and a day with no session has no heading.
- [ ] AC-009 `[auto]`: Each row shows the time, the client name, the pet names, the service name and the state tag (D4); it shows no email, address, signature, release choice or token.
- [ ] AC-010 `[auto]`: A month with no sessions shows a "No sessions in this month" notice with the month's name, not an empty page.
- [ ] AC-011 `[auto]`: A session whose time has passed and that is still `confirmed` shows in its month like any other (it is not hidden or marked as an error).

---

### US-003: Move between months

**As a** photographer
**I want to** page to the next and the previous month and back to today
**So that** I can plan ahead and look back

**Requirements:** F-34 scope (calendar)

#### Acceptance Criteria

- [ ] AC-012 `[auto]`: Without a `month` in the address the page shows the current month in America/Chicago, taken from the time passed in (the first moment of a Chicago month included).
- [ ] AC-013 `[auto]`: `?month=2027-03` shows March 2027; a value that is not `YYYY-MM`, such as `2027-13`, `abc` or `2019-12`, shows the current month and no error.
- [ ] AC-014 `[auto]`: The page has a Previous month link and a Next month link to the neighbouring months (December to January moves to the next year and back), and a Today link to the current month, which is not shown while the current month is shown.
- [ ] AC-015 `[auto]`: The heading names the month and year (for example "March 2027").

---

### US-004: Go from a session to its photos

**As a** photographer
**I want to** open a session's photos from the list
**So that** I upload and publish them without searching for the booking

**Requirements:** F-34 scope (each session opens the booking's Photos page)

#### Acceptance Criteria

- [ ] AC-016 `[auto]`: Each session row links to `/admin/bookings/<id>/photos` of its booking, and a second link on the row opens the request (`/admin/bookings/<id>`).
- [ ] AC-017 `[auto]`: The Photos page of a booking keeps Sessions highlighted in the admin navigation and its back link returns to the Sessions page.
- [ ] AC-018 `[auto]`: On the request detail page the Photos link is a button with the same destination, shown wherever the link is shown today; its label is "Photos" and a screen reader announces it as a link.
- [ ] AC-019 `[auto]`: The dashboard's Sessions links (F-23) open this page and no longer show the "not available yet" notice.

---

### US-005: A page that is safe and fits the admin frame

**As a** photographer
**I want to** the page to be private, fast to load and usable on a phone
**So that** I can check my sessions from anywhere

**Requirements:** F-34 scope; architecture decisions 30 and 31

#### Acceptance Criteria

- [ ] AC-020 `[auto]`: A visitor who is not the signed-in admin gets the sign-in redirect, not the page and not the read; the section is marked built in the admin sections list and its not-available page is no longer served for it.
- [ ] AC-021 `[auto]`: The page reads the month through the read function of `server` only, never a repository or the site's own API; the read takes the month and the current time as arguments.
- [ ] AC-022 `[auto]`: When the read fails, the page shows an error notice with a retry link (the page's own address) instead of a list, and the admin frame still renders; the log holds the error code only, no name.
- [ ] AC-023 `[auto]`: The texts of the page come from `admin.en.json` (English only); the styles use tokens only.
- [ ] AC-024 `[device]`: On a phone (about 390 px) the list has no sideways scroll, the month links, the row links and the Photos button are at least 44 px high and easy to hit, and on a laptop the page reads comfortably; the rows match the Requests page for the same bookings.

---

## Requirement Coverage

| Requirement | Covered by |
|---|---|
| A session is a booking that is approved, the deposit paid or not yet (owner, D1) | AC-001, AC-002, AC-003, AC-004, AC-005 |
| The Sessions section becomes a calendar of scheduled sessions (agenda by day, D2) | AC-006, AC-007, AC-008, AC-010, AC-011, AC-012, AC-013, AC-014, AC-015 |
| Each session shows date and time, client and pet names and the service | AC-006, AC-009 |
| Each session opens the booking's Photos page | AC-016, AC-017 |
| On the request page the Photos link becomes a button | AC-018 |
| The dashboard's Sessions links open this page | AC-019 |
| Private, read-only, one read function (decision 30), admin frame | AC-020, AC-021, AC-022, AC-023, AC-024 |
