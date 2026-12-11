# User Stories — One container per entity (F-33)

Feature entry: `spec/documents/features.md` → F-33
Requirements owned by this feature: the F-33 scope items (see Requirement Coverage)

## Decisions (Specify, 2026-12-10)

- **D1 Layout:** the database `wcs` holds seven containers. New: `services` (document type `service`), `bookings` (`booking`), `referrers` (`referrer`, `referralShare`, `payout`), `settings` (`studioSettings`, `pricingSettings`), `holidays` (`holidayDate`). Unchanged: `content` (`pageText`, `policyVersion`, `emailTemplate`) and `portfolio` (`portfolioPhoto`, `portfolioFilters`). The shared `catalog` container is gone. Owner request, 2026-12-10.
- **D2 Partition key:** `/type` for the five new containers, as `catalog` and `content` have it, so the services replace-all stays one transactional batch and the reads by type stay single-partition. `portfolio` keeps `/id`.
- **D3 No migration:** nothing is deployed and the Cosmos DB emulator holds only test data. Rerunning the seed fills the new containers; the old `catalog` container left in a developer's emulator is not read and is deleted by hand (the runbook says how).
- **D4 Throughput unchanged:** no container has throughput of its own; all seven share the database's 1000 RU/s (decision 20), well under the 25 containers a shared-throughput database allows. The account's throughput limit and the data-plane role (scope: the account) are unchanged.
- **D5 One place:** the container of each document type is named once, in the container map of `server` (`COSMOS_CONTAINERS`, now one entry per container, each with its document types), and Bicep declares the same list; a test ties the two together.
- **D6 No behaviour change:** no document shape, rule, route, page or screen changes; the F-07, F-11, F-12, F-13 and F-14 criteria keep passing on the new layout.
- **D7 Order:** done before the first deployment (F-32), so production starts with the final layout.

## Out of Scope

- Migrating data from `catalog` (D3).
- Moving the content of `content` or `portfolio` (page texts, policies, email templates, portfolio photos and filters stay).
- A different partition key, throughput per container, autoscale or a second database.
- Any change to a document shape, a rule, an API route or a screen.
- The first deployment itself and the seed of the production content (F-32).

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-33 AC-003`).

### US-001: Each document type has its own container in code

**As a** developer
**I want to** have one container per entity in the repositories
**So that** each kind of data is kept apart and found by name

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: the container map of `server` lists exactly seven containers, `content`, `portfolio`, `services`, `bookings`, `referrers`, `settings` and `holidays`, each with its partition key (`/type` for all but `portfolio`, which is `/id`) and the document types it holds as in D1; no container is named `catalog`.
- [ ] AC-002 `[auto]`: every Cosmos DB repository reads and writes in the container of its document type: services in `services`, bookings in `bookings`, referrers, shares and payouts in `referrers`, studio settings and pricing settings in `settings`, holiday dates in `holidays`, and the page texts, policy versions and email templates in `content`; the fake of the SDK's container records the container id of each call and a test asserts it for every repository.
- [ ] AC-003 `[auto]`: a document type that is not in the map of its container is refused with a typed error and nothing is written; no document type appears in two containers.
- [ ] AC-004 `[auto]`: the services replace-all is still one transactional batch in the `service` partition of `services`, and a policy publish with the retiring of the previous version is still one batch in `content`.
- [ ] AC-005 `[auto]`: the conditional write of a holiday date (`putIfVersion`, F-14) and the list of bookings by fingerprint and by referrer work in `holidays` and `bookings`, with the same results as before.
- [ ] AC-006 `[auto]`: the repository contract suites of F-07, F-12, F-13 and F-14 run unchanged against the in-memory repositories and against the Cosmos DB implementations on the fake, and all pass.

### US-002: The infrastructure declares the seven containers

**As a** developer
**I want to** have Bicep create the same containers
**So that** the deployed database matches the code

#### Acceptance Criteria

- [ ] AC-007 `[auto]`: `infra/modules/cosmos.bicep` declares the seven containers of D1 with their partition keys, none with throughput of its own, and no `catalog`; the compiled template is checked by the infra tests (F-07 AC-028 is updated).
- [ ] AC-008 `[auto]`: a test reads the container ids and partition keys from the compiled Bicep and from the container map of `server` and asserts they are equal.
- [ ] AC-009 `[auto]`: the throughput limit of the account (1000 RU/s), the keys-off setting, the data-plane role assignment (scope: the account) and the database settings of the `web` app are unchanged, as the existing infra tests assert.

### US-003: The seed and the local setup use the new layout

**As a** developer
**I want to** seed an empty emulator and run the app
**So that** the site and the admin area work locally

#### Acceptance Criteria

- [ ] AC-010 `[auto]`: the seed creates the seven containers when missing (with the partition keys of D1), writes each document type into its container and rerunning it creates nothing twice and overwrites no edit.
- [ ] AC-011 `[auto]`: no code reads or writes a container named `catalog`; a test searches the sources of `server` and `web` for it.
- [ ] AC-012 `[device]`: with a fresh emulator the seed fills the seven containers (the Data Explorer shows each with its documents), the repository contract tests against the emulator pass (`npm run test:cosmos -w @wcs/server`), and the old `catalog` container of an earlier emulator is deleted by following the runbook.

### US-004: Nothing changes for the user

**As** the photographer and a visitor
**I want to** use the site and the admin area as before
**So that** the split is invisible

#### Acceptance Criteria

- [ ] AC-013 `[auto]`: the full test suite of the workspaces (pages, admin lists and forms, the booking request, the referral program, the holiday dates) passes with no change to an expectation about behaviour; only tests that name a container change.
- [ ] AC-014 `[device]`: on the emulator with the new layout the public site shows the services and prices, a request is sent from `/book` and stored in `bookings`, a Holiday mini request holds its slot in `holidays`, and the admin area lists and saves services, pricing, holiday dates and referrers.

### US-005: The documents describe the layout

**As a** developer
**I want to** have the documents say where each entity lives
**So that** no text points to `catalog`

#### Acceptance Criteria

- [ ] AC-015 `[auto]`: `architecture.md` §3 names the container of each entity (`Service`, `PricingSettings`, `StudioSettings`, `Referrer`, `ReferralShare`, `Payout`, `HolidayDate`, `Booking`), §4 "Database" lists the seven containers, and a new decision in §6 records F-33 D1 to D7 and says it replaces F-07 D7; the document tests that assert the old `catalog` wording (F-12 AC-002 and the other tests of `documents.test.ts` that name it) are updated.
- [ ] AC-016 `[auto]`: `infra/README.md` and `CLAUDE.md` name the seven containers where they named the three (the "Seed the database" step, the emulator setup) and say how to delete the old `catalog` container of an earlier emulator; no document says "the `content`, `catalog` and `portfolio` containers".
- [ ] AC-017 `[auto]`: no comment or message in `source` says that a document type is stored in `catalog` (the word is kept for the F-04 product catalog and the email catalog).

---

## Requirement Coverage

| Requirement (scope item of F-33) | Covered by |
|---|---|
| `services` container for the service documents | AC-001, AC-002, AC-004 |
| `bookings` container for booking requests and bookings | AC-001, AC-002, AC-005 |
| `referrers` container for referrers, shares and payouts | AC-001, AC-002, AC-006 |
| `settings` container for pricing, studio and other site settings | AC-001, AC-002 |
| `holidays` container for holiday dates and slots | AC-001, AC-002, AC-005 |
| `content` keeps page texts, policies, email templates; `portfolio` unchanged | AC-001, AC-002, AC-004 |
| Replaces the shared `catalog` container | AC-001, AC-003, AC-011, AC-017 |
| Bicep templates and their tests | AC-007, AC-008, AC-009 |
| Container list and the Cosmos factory | AC-001, AC-005, AC-008 |
| The seed | AC-010, AC-012 |
| Repositories and their contract tests | AC-002, AC-003, AC-004, AC-006 |
| `architecture.md` (§3, §4, a new decision) and the runbook | AC-015, AC-016 |
| No data migrated | AC-012, AC-016 |
| Behaviour unchanged | AC-013, AC-014 |
| Done before the first deployment (F-32) | AC-007, AC-016 |
