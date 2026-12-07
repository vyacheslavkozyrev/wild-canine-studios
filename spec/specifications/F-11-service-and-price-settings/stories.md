# User Stories — Service and price settings (F-11)

Feature entry: `spec/documents/features.md` → F-11
Requirements owned by this feature: the F-11 scope items listed in **Requirement Coverage**; the `saveService` error path deferred from F-07 T012 (F-08 Out of Scope).

Decisions from Specify (owner, 2026-12-06):

- **D1 — The terms are copied onto the booking.** `core` gets a booking terms record — the service's id, name (English and Spanish), session length, photo count and price, and the deposit, extra photo price, referral discount percent and delivery days in force — built by a pure function from a service and the pricing settings. A `Booking` carries its terms as a required field; F-14 builds them when the request is made. The order totals, the deposit amount and the delivery due date are computed from the booking's terms, never from the live catalog, so a later change of a service or a setting never alters a booking or order already priced.
- **D2 — Add, never delete.** The photographer can add a service. No service is ever deleted; one that is no longer offered is made inactive, so every booking still finds its service. A new service's id is made once from its English name (`Puppy portrait` → `puppy-portrait`; `-2`, `-3`… when taken) and never changes. Its availability (holiday dates only, or any date) is chosen when it is added and cannot be changed afterwards.
- **D3 — Amounts typed in dollars.** Prices are typed as dollars (`175` or `175.00`) and turned into whole cents by `core`; more than two decimals, a sign, letters or an empty field are refused. The service price, the deposit and the extra photo price are each at least $1.00 (Stripe charges nothing smaller than $0.50).
- **D4 — Every price covers the deposit.** Every service, active or inactive, keeps its price after the referral discount at or above the deposit. A service change that breaks this is refused (F-04's `validateService`); so is a deposit change that would break it for any service, naming the service.
- **D5 — At least one active service.** A change that would leave no active service is refused.
- **D6 — Order by moving.** The order of the services is changed with "Move up" and "Move down" on the list; the sort orders are renumbered 1, 2, 3… and saved together.
- **D7 — One section, three pages.** The Services section (`/admin/services`, replacing its "not available yet" page) holds the list of services and the "Prices and delivery" form; a service is edited at `/admin/services/<id>` and added at `/admin/services/new`. The admin forms work as F-08's Content forms do (labels, field errors, "Saving…", the saved message).

## Out of Scope

- Storing bookings and orders and building their terms at request time (F-14 onwards); F-11 defines the terms record and the functions that compute from it.
- Editing the referral discount rate (F-13), the restoring fee, the gallery window, the storage period, the deposit wait and the reopening period: they keep their launch values and are carried unchanged by every save of the pricing settings.
- Holiday dates, slots and the holiday delivery date (F-12).
- Deleting a service, changing a service's id or availability after it is added (D2).
- Photos of a service, prints and other add-ons (decision 34).
- Concurrency control between two open editors: the last save wins (one photographer).
- A Spanish admin interface (F-08 D3).

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-11 AC-003`).

### US-001: A booking keeps the terms it was priced with

**As a** developer
**I want** each booking to carry a copy of the service and prices in force when it was made
**So that** a later change of a service or a setting never alters a booking or order already priced

**Requirements:** F-11 a change never alters a booking or order already priced; D1

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: `core` exports the booking terms type, its schema and `bookingTerms(service, settings)`, which returns the service's id, English and Spanish names, session minutes, photo count and price in cents, and the settings' deposit, extra photo price, referral discount percent and delivery days. It refuses an inactive service (`service_inactive`) and settings or a service that fail their schemas (the field's path and code, never the value). It reads no clock and no outside state.
- [ ] AC-002 `[auto]`: `Booking` has a required `terms` field checked by the terms schema. The booking request schema (what a client sends) has no terms: a request body with a `terms` field does not set them.
- [ ] AC-003 `[auto]`: `computeOrderTotals`, the deposit amount and the delivery due date take the service price, photo count, extra photo price, referral discount, deposit and delivery days from a booking's terms. Table test: a booking priced with Gotcha Day at $175.00, deposit $20.00, extra photo $10.00, discount 10 % and 7 days gives the same totals, deposit and due date before and after the catalog changes to $250.00, $30.00, $15.00, 20 % and 10 days, and after Gotcha Day is made inactive.

---

### US-002: Seeing the services

**As a** photographer
**I want to** see all my services with their lengths, photos and prices in one list
**So that** I know what clients can book and at what price

**Requirements:** F-11 services (names, session length, photo count, price, active, order); D7

#### Acceptance Criteria

- [ ] AC-004 `[auto]`: `/admin/services` replaces the F-08 "not available yet" page for Services and lists every service, active and inactive, in sort order, each row with its English name (linking to `/admin/services/<id>`), session length ("45 min"), photo count ("10 photos"), price ("$175.00"), availability ("Holiday dates only" or "Any date") and status ("Active" or "Inactive"). An "Add a service" link opens `/admin/services/new`. All labels come from `admin.en.json`.
- [ ] AC-005 `[auto]`: With the launch content seeded (F-07 seed, idea decision 17), the list shows Holiday mini (20 min, 5 photos, $100.00, Holiday dates only), Gotcha Day (45 min, 10 photos, $175.00, Any date) and Standard (60 min, 15 photos, $200.00, Any date), all active, in that order; the Prices and delivery form shows a deposit of $20.00, an extra photo price of $10.00 and a delivery time of 7 days.
- [ ] AC-006 `[auto]`: When the services or the pricing settings can't be read (`unavailable`), the page shows "Couldn't load the services. Please try again." in place of the list and the form, and no service data. `/admin/services/<id>` with an unknown id answers 404.

---

### US-003: Editing a service

**As a** photographer
**I want to** change a service's name, description, length, photo count, price and whether it is offered
**So that** the site and new bookings use the new values without a developer

**Requirements:** F-11 services (names and descriptions in both languages, session length, photo count, price, active); D3, D4, D5

#### Acceptance Criteria

- [ ] AC-007 `[auto]`: `/admin/services/<id>` shows a form filled with the service: name (English, Spanish), description (English, Spanish), session length in minutes, number of photos, price in dollars ("175.00"), and an "Active (offered to clients)" checkbox, each with a visible label; the English and Spanish fields are labelled with their language. The availability is shown as text ("Holiday dates only" or "Any date") with "Can't be changed after the service is added.", not as a field.
- [ ] AC-008 `[auto]`: Saving sends the form to the admin route, which calls `saveService` with the current time; on success the page shows "Saved. The site shows the change now." and the form holds the saved values. The home, services and FAQ pages show the new name, description, length, photo count and price on their next request (F-07 AC-013 revalidation); an inactive service is not shown on them.
- [ ] AC-009 `[auto]`: A value refused by `core` — an empty name or description in either language, a length or photo count that is not a positive whole number, a price that is empty, not dollars with at most two decimals, or below $1.00, or a price whose amount after the referral discount is below the deposit — is shown next to its field as a message from the admin message file (one per error code; the deposit message gives the deposit and the discount: "After the 10% referral discount, the price must still cover the $20.00 deposit."), the field gets `aria-invalid="true"` and `aria-describedby` pointing at the message, focus moves to the first wrong field, the typed values stay in the form, and nothing is saved.
- [ ] AC-010 `[auto]`: Unticking "Active" on the only active service and saving is refused with "At least one service must stay active." next to the checkbox, and nothing is saved.
- [ ] AC-011 `[auto]`: When the save fails with `unavailable`, or because the pricing settings are missing (`not_found`, the F-07 T012 error path), the form shows "Couldn't save. Please try again." above the save button, keeps the typed values, and nothing is shown as saved. While a save is in progress the save button is disabled and says "Saving…".

---

### US-004: Adding a service

**As a** photographer
**I want to** add a new service
**So that** I can offer a new kind of session without a developer

**Requirements:** F-11 services; D2, D3, D4

#### Acceptance Criteria

- [ ] AC-012 `[auto]`: `/admin/services/new` shows the fields of AC-007, empty, with "Active" ticked, and an availability choice "Holiday dates only" / "Any date" with nothing preselected and the note "Can't be changed after the service is added."
- [ ] AC-013 `[auto]`: Saving a valid new service stores it last in the order, with an id made from its English name by `core` (lower case, letters and digits of the Latin alphabet with accents removed, words joined by `-`; `-2`, `-3`… when the id is taken or reserved — `new` and `order` are admin paths; `service` when nothing is left), then opens `/admin/services/<id>` with "Service added. The site shows the change now." Table test of the id function: `Puppy portrait` → `puppy-portrait`, `Día de playa!` → `dia-de-playa`, `Standard` with `standard` taken → `standard-2`, `★★★` → `service`, `New` → `new-2`.
- [ ] AC-014 `[auto]`: The checks of AC-009 apply, and a missing availability is shown next to the choice with "Choose when this service can be booked."; nothing is saved and no id is used up.

---

### US-005: Ordering services and switching them on and off

**As a** photographer
**I want to** set the order the services are shown in
**So that** clients see them in the order I choose

**Requirements:** F-11 services (order); D6

#### Acceptance Criteria

- [ ] AC-015 `[auto]`: Each row of the list has "Move up" and "Move down" buttons with accessible names that include the service's name ("Move Gotcha Day up"); the first row has no "Move up" and the last no "Move down". Pressing one swaps the service with its neighbour, saves the new order through the admin route (sort orders 1, 2, 3… for all services at once), shows "Order saved. The site shows the change now.", and keeps focus on the moved row's button in its new place. Saving the order updates only the list: values typed in the Prices and delivery form stay. While the order is saving, every Move button is inactive (`aria-disabled="true"`, focus kept) until the save answers. The home and services pages list the active services in the new order on their next request.
- [ ] AC-016 `[auto]`: When saving the order fails, the list goes back to the stored order and shows "Couldn't save the order. Please try again."; the order change function refuses a list that is not exactly the stored service ids (`invalid_order`) and stores nothing.

### US-006: Deposit, extra photo price and delivery time

**As a** photographer
**I want to** change the deposit, the price of an extra photo and the delivery time
**So that** the site and new bookings use them without a developer

**Requirements:** F-11 deposit amount, extra photo price, delivery time; D3, D4

#### Acceptance Criteria

- [ ] AC-017 `[auto]`: `/admin/services` has a "Prices and delivery" form filled with the deposit ("20.00"), the extra photo price ("10.00") and the delivery time in days ("7"), each with a visible label and a hint (the deposit: "Paid when a booking is approved, credited to the order."; the delivery time: "Photos are delivered within this many days of the session. Holiday minis use their own delivery date.").
- [ ] AC-018 `[auto]`: Saving calls `savePricingSettings` with the three new values and every other setting (referral discount, restoring fee, gallery window, storage period, deposit wait, reopening period) as stored; on success the form shows "Saved. The site shows the change now." and the services and FAQ pages show the new deposit, extra photo price and delivery time on their next request.
- [ ] AC-019 `[auto]`: An amount that is empty, not dollars with at most two decimals or below $1.00, a delivery time that is not a positive whole number, or a deposit that would be more than a service's price after the referral discount (message naming the first such service in sort order: "The deposit can't be more than Holiday mini's price after the referral discount ($90.00).") is shown next to its field as in AC-009, and nothing is saved.
- [ ] AC-020 `[auto]`: Failures and the saving state behave as in AC-011 for this form.

---

### US-007: Change functions and admin routes

**As a** developer
**I want** the service and price changes to go through `server`'s change functions and thin admin routes
**So that** every rule is checked in `core` and only the admin can change prices

**Requirements:** F-11 changes (architecture decision 30); D2, D4, D5, D6

#### Acceptance Criteria

- [ ] AC-021 `[auto]`: `core` exports a catalog check that, given all services and pricing settings, returns `price_below_deposit` with the id of the first service in sort order whose price after the referral discount is below the deposit, and `last_active_service` when no service is active; and a parser of dollar amounts into cents (table test: `175` → 17500, `175.5` → 17550, `0.99` → refused `below_minimum`, `1.234`, `-5`, `$5`, `5,00`, ` ` → refused `invalid_amount`).
- [ ] AC-022 `[auto]`: `savePricingSettings` refuses settings that fail the catalog check against the stored services; `saveService` refuses a change that fails it for the catalog with the change applied, a change of a stored service's availability (`availability_fixed`), and a new service whose id is taken; a function to save the order stores the sort orders of all services at once. A refused change writes nothing and calls no revalidation; a successful one revalidates the catalog tags (F-07 AC-013).
- [ ] AC-023 `[auto]`: The admin routes — save a service, add a service, save the order, save the prices and delivery — each only wraps its change function: without an admin session they answer 401 and change nothing (as the F-08 admin routes); a refused value answers 400 with each error's field path and code; `unavailable` answers 503; success answers 200 with the saved data. No route logs a request body.

---

### US-008: The new prices on the site

**As a** photographer
**I want to** see a price change on the live site at once
**So that** I can trust what clients read

**Requirements:** F-11 changes live without a deploy (features.md content management)

#### Acceptance Criteria

- [ ] AC-024 `[device]`: With the emulator seeded and the web app running (`CLAUDE.md` Setup), signed in as the admin: change Standard's price to $210.00, the deposit to $25.00 and the delivery time to 6 days, and move Standard to the top; reload the public services page in English and Spanish (no restart): it shows Standard first at $210.00 and the new deposit and delivery time. Put the launch values back afterwards.

---

### US-009: Not losing typed changes

**As a** photographer
**I want to** be warned before I leave a form with changes I haven't saved
**So that** I don't lose a price or a description by accident

**Requirements:** F-11 services, deposit, extra photo price, delivery time; D7 (as F-08 AC-050)

#### Acceptance Criteria

- [ ] AC-025 `[auto]`: In the service form, the add form and the Prices and delivery form, leaving with unsaved edits — through "← Services", a navigation entry, "View site", "Sign out", or a service's name link in the list — first asks "Leave without saving? Your changes will be lost." with "Leave" and "Stay"; "Stay" keeps the page and the typed values, "Leave" goes on; with no unsaved edits nothing is asked; closing or reloading the tab with unsaved edits triggers the browser's own leave prompt (`beforeunload`). (Added at UX approval.)

---

## Requirement Coverage

| Requirement | Covered by |
|---|---|
| F-11 services: names and descriptions in both languages | AC-004, AC-007, AC-008, AC-009, AC-012 |
| F-11 services: session length, photo count, price | AC-004, AC-007, AC-008, AC-009, AC-021 |
| F-11 services: active | AC-004, AC-007, AC-008, AC-010, AC-021, AC-022 |
| F-11 services: order | AC-004, AC-015, AC-016, AC-022 |
| F-11 adding a service (D2) | AC-012, AC-013, AC-014, AC-022 |
| F-11 deposit amount | AC-017, AC-018, AC-019, AC-021, AC-022 |
| F-11 extra photo price | AC-017, AC-018, AC-019 |
| F-11 delivery time | AC-017, AC-018, AC-019 |
| F-11 launch values of idea decision 17 as the initial data | AC-005 |
| F-11 a change never alters a booking or order already priced | AC-001, AC-002, AC-003 |
| F-11 changes through server change functions and admin routes | AC-006, AC-011, AC-020, AC-021, AC-022, AC-023 |
| F-11 changes live without a deploy | AC-008, AC-015, AC-018, AC-024 |
| F-11 forms keep typed changes (UX approval) | AC-015, AC-025 |
| F-07 T012 deferred `saveService` error path | AC-011 |
