# User Stories — Content in the database (F-07)

Feature entry: `spec/documents/features.md` → F-07
Requirements owned by this feature: the F-07 scope items listed in **Requirement Coverage**; architecture decision 30 (all content in the database, behind three layers); architecture decision 11 (policies versioned; a signed text stays readable).

Decisions from Specify (owner, 2026-12-05):

- **D1 — Local Cosmos DB emulator for local runs; in-memory for tests.** When the app runs locally (`npm run dev`), it reads and writes the Linux Cosmos DB emulator in Docker (the ARM64 "vNext" image), configured by environment variables in `source/apps/web/.env.local` (git-ignored). The deployed environment is "develop" and uses the real Cosmos DB account of F-03 with the `web` managed identity (keys off). Every test in `task-check.sh` uses the in-memory repositories or a fake of the SDK, so the check stays offline and needs no Docker; the same repository contract suite can also be run against the emulator with a separate command, as a device check. The emulator's key is publicly known, but it is still read from the environment only, and key authentication is refused for any endpoint other than the local emulator.
- **D2 — Policy versions are published, with a separate legal review flag.** A policy version has a `status` (`draft`: being written, not public; `published`: the one the site shows; `retired`: replaced, still readable) and a `legalReview` (`pending` or `reviewed`). The "under legal review" banner (F-06 AC-024) shows while the published version's `legalReview` is `pending`. The seed stores the eight launch policies as `v0.1`, `published`, `legalReview: pending`. After the attorney's review the owner publishes a new version marked `reviewed`.
- **D3 — The seed creates missing documents only.** The seed script creates each launch document that does not exist yet, never overwrites one that does (so an edit made by the photographer is kept), and reports what it created and what it kept. It is safe to run again, on the emulator or on the develop database.
- **D4 — No change routes until F-08.** F-07 adds public read routes only. The change functions in `server` are called by the seed script and the tests; F-08 adds the admin change routes together with the admin role.
- **D5 — A failed read keeps the cached page, else an error.** A page already cached keeps being served when the database fails. A page not cached yet answers with the site's error page in the request's language and status 500 (503 for the API routes; amended 2026-12-05), and that answer is not cached, so the next request tries again. The log line names the document type and an error code only.
- **D6 — Images stay files for now.** The featured photos' image files stay in `source/apps/web/public/portfolio/`; the database holds each photo's record (path, size, descriptions, order, published, best photo). F-10 moves portfolio images to Blob Storage.
- **D8 — Fresh reads in development, a one-hour expiry in production (amended 2026-12-05 at Verify).** With `next dev`, the read functions are not cached, so a document edited directly in the emulator shows on the next reload. In production, the cached reads keep their tags and on-demand revalidation, and also expire after one hour, so a document edited directly in the database (not through a change function) shows within an hour.
- **D7 — Three containers.** The content documents live in one database (`wcs`, F-03) in three containers: `content` (studio settings, page texts, policy versions; partition key `/type`, so a policy's publish and the retiring of its previous version are one transactional batch), `catalog` (services and pricing settings; partition key `/type`) and `portfolio` (photos; partition key `/id`). They share the database's free throughput.

The F-06 pages keep their look, their URLs and their behaviour; only where they read from changes. No screens are added: the screens that edit content are part of F-08's admin area.

## Out of Scope

- The admin role, the admin change routes and the screens that edit settings, page texts and policy versions (F-08); editing services and prices (F-11) and the portfolio (F-10), which use the change functions of this feature.
- Moving portfolio images to Blob Storage and the portfolio page with its filters (F-10).
- A public page listing a policy's retired versions; F-15 decides how a signed text is shown. F-07 provides the read function that returns any published or retired version.
- Deleting a draft policy version, and the history of edits to settings and page texts (only the current document and its `updatedAt` are kept).
- Concurrency control between two editors (one photographer edits; F-08 may add it).
- The holiday dates, bookings and every other document type (their own features add their containers).
- Creating the Azure resources and running the seed on the develop database (after F-03 is deployed; device checks here).
- Message-file labels: they stay in `messages/*.json` and are not moved.

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-07 AC-003`).

### US-001: Content documents described in `core`

**As a** developer
**I want to** have one Zod schema and its rules in `core` for each content document
**So that** every document is checked the same way, whether it is written by the seed, an admin change or read back from the database

**Requirements:** F-07 data layer (Zod schemas in `core`); studio settings, page texts, policy versions, services and prices, featured photos; D2

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: `core` exports a schema and a `validate…` function for each document: studio settings (name, email, owner's first name, site address, phone, Instagram handle, and the service area: town, state, radius in miles, the statement in English and Spanish; `updatedAt`), page text (page part id, one of `home`, `services`, `about`, `faq`, `prepare`, `contact`; Markdown body in English and Spanish; `updatedAt`), policy version (policy id, one of the eight; version; `status`; `legalReview`; title and Markdown body in English and Spanish; `updatedAt`; `publishedAt`, required once published) and portfolio photo (id, image path, width, height, description in English and Spanish, order, published, best photo). Services and pricing settings keep their existing F-04 schemas. Every document schema also checks its `type` field.
- [ ] AC-002 `[auto]`: Each schema refuses bad input with a stable error code and the field path, never the value (table-driven, at least one negative case per field): an empty required text, an empty Spanish or English body, an email that is not an address, a site address that is not `https://` or ends in `/`, a radius that is not a positive whole number, an Instagram handle with `@` or spaces, a version not matching `v` followed by numbers, an unknown policy or page part id, a photo with a width or height that is not a positive whole number. The studio settings schema has no street address or postal code field, and an input carrying one is refused.
- [ ] AC-003 `[auto]`: `core` gives the policy version rules as pure functions over the versions of one policy and the time passed in: a new draft is allowed only when the policy has no draft, and its version is greater than every existing version (`v0.1` < `v0.2` < `v1.0` < `v1.10`, compared number by number); only a draft can be edited; publishing a draft returns the draft as `published` with `publishedAt` set to the given time and the previously published version, if any, as `retired`; a published or retired version is never changed (each refusal has its own error code: `draft_exists`, `version_not_greater`, `not_a_draft`, `not_found`).
- [ ] AC-004 `[auto]`: `core` gives `currentPolicyVersion(versions)`: the one published version, or none; and `isUnderLegalReview(version)`: true while `legalReview` is `pending`. Given versions where more than one is published, it returns an error code instead of choosing one.

### US-002: Repositories, the only users of the Cosmos DB SDK

**As a** developer
**I want to** store each document type through one repository, with a Cosmos DB and an in-memory implementation that behave the same
**So that** tests and the rest of the code never depend on the database client, and the database can be swapped without changing callers

**Requirements:** F-07 data layer (one repository per document type in `server`, the only code that uses the SDK, each with an in-memory implementation); D1, D7

#### Acceptance Criteria

- [ ] AC-005 `[auto]`: `server` has one repository interface per document type (studio settings, page texts, policy versions, services, pricing settings, portfolio photos), each with a Cosmos DB implementation and an in-memory implementation. The policy version repository writes a publish (the new published version and the retired one) as one transactional batch in the Cosmos DB implementation, and all at once in the in-memory one.
- [ ] AC-006 `[auto]`: One repository contract suite per interface runs against the in-memory implementation in `task-check.sh`: a document written is read back equal; reading a missing document returns "not found", not an error; lists come back in their defined order (services by sort order, photos by order, policy versions by version); a publish that would break a rule of AC-003 leaves the stored versions unchanged.
- [ ] AC-007 `[auto]`: The Cosmos DB implementations are tested with a fake of the SDK's container (no network): they use the container and partition key of D7, read with point reads where the id is known, send parameterised queries (no value is concatenated into the query text), and validate every document they read with the `core` schema. A stored document that fails validation is reported as an `invalid_document` error naming the document type, never returned and never logged with its content.
- [ ] AC-008 `[auto]`: `@azure/cosmos` and `@azure/identity` are dependencies of `server` only, and are added to `architecture.md` §5 first. A lint rule fails any file outside `server`'s repository folder that imports `@azure/cosmos` (checked with sample files in the lint rule tests).
- [ ] AC-009 `[auto]`: One factory in `server` builds the repositories from the environment: with `COSMOS_ENDPOINT` and `COSMOS_DATABASE` set it uses Cosmos DB, with the managed identity (`AZURE_CLIENT_ID`) by default and with `COSMOS_KEY` only when the endpoint's host is `localhost` or `127.0.0.1` (the emulator); a key with any other host is refused with an error naming the variable, not its value; a missing endpoint or database name is an error naming the missing variable. No test, fixture or committed file holds a key; `.env.example` lists the variable names with empty values and the emulator's start command.
- [ ] AC-010 `[device]`: With the emulator running (`docker run` of the vNext image, as the Setup section of `CLAUDE.md` describes) and the containers created by the seed, `npm run test:cosmos` runs the same contract suites of AC-006 against the Cosmos DB implementations and all pass.

### US-003: Read and change functions in `server`

**As a** developer
**I want to** read and change content only through functions in `server` that apply `core`'s rules and revalidate the pages
**So that** pages, route handlers, the seed and later the admin area all go through one checked path

**Requirements:** F-07 API layer (read and change functions in `server`, the only callers of the repositories; changes validated by `core`, written through the repositories, and revalidate the affected pages); policies as versions; D2, D4

#### Acceptance Criteria

- [ ] AC-011 `[auto]`: `server` exports read functions: the studio settings; a page text by id; the current published version of a policy; a policy version by id and version (published or retired only; a draft is "not found"); the active services in sort order and the pricing settings (replacing F-06's catalog reader); the best published photos in order (replacing F-06's portfolio reader). Each returns the data or a typed error (`not_found`, `unavailable`, `invalid_document`), never throws an SDK error to its caller.
- [ ] AC-012 `[auto]`: `server` exports change functions: update the studio settings; save a page text; create a policy draft; edit a draft; publish a draft; save a service; save the pricing settings; save a portfolio photo. Each takes the current time from its caller, validates the input with `core` before writing (invalid input writes nothing and returns `core`'s error code and field path), and sets `updatedAt`. Publishing applies the AC-003 rules; a refused change writes nothing.
- [ ] AC-013 `[auto]`: Each successful change calls the revalidator given to the change functions with the cache tags of the content it changed, and only those: studio settings → every public page; a page text → the pages that show that part (`home` → home; `services` → services; `about` → about; `faq` and `prepare` → FAQ; `contact` → contact); a policy publish → that policy's page; services or pricing settings → home, services, FAQ, the services endpoint and the home page's structured data; a photo → home and the featured photos endpoint. A refused change calls no revalidation. `web` gives the revalidator, built on Next.js tag revalidation.
- [ ] AC-014 `[auto]`: The repositories are called only from the read and change functions and the seed script: a lint rule fails an import of a repository module from `web`, `jobs` or any other `server` module (checked with sample files).

### US-004: Pages read the database through the read functions

**As a** visitor
**I want to** see the same pages as before, now filled from the database
**So that** a phone number, a text, a policy or a price changed by the photographer is live without a deploy

**Requirements:** F-07 presentation layer (pages call the read functions directly, never a repository or the SDK, enforced by lint); public pages rendered on the first request, cached and revalidated, the build needs no database; studio settings, page texts, policies, services and prices, featured photos; D2, D5

#### Acceptance Criteria

- [ ] AC-015 `[auto]`: The home, services, about, FAQ, contact and eight policy pages, the footer, the structured data and every `mailto:` link take their studio details, written texts, policy texts, services, prices and photos from the read functions. With in-memory repositories holding values that differ from the launch content (another phone, Instagram handle, email, about text, FAQ question, policy body, price, photo description), every page shows the repository's values and none of the launch ones. The F-06 behaviour tests (sections, order, value fields filled from the pricing settings, placeholders for an empty phone or handle, links of the current language) pass against the repositories.
- [ ] AC-016 `[auto]`: Each policy page shows the policy's current published version: its title, its version and its `updatedAt` date in the current language, and its body. The legal review banner (F-06 AC-024 text) shows while `legalReview` is `pending` and not once it is `reviewed`. A draft newer than the published version is never shown. A policy with no published version answers 404.
- [ ] AC-017 `[auto]`: A function in `server` returns the version a signature records (F-15): the current published version of a policy, the same for both languages; it replaces F-06's `web` function (F-06 AC-025).
- [ ] AC-018 `[auto]`: Pages, layouts and components of `web` import neither a repository module, `@azure/cosmos` nor the site's own `/api` routes; they call the read functions. A lint rule enforces it (checked with sample files), next to the existing `"use client"` rule.
- [ ] AC-019 `[auto]`: The public pages are rendered on their first request and cached with the cache tags of AC-013: `next build` succeeds with no `COSMOS_*` variable set and reads no database, and after a change function runs, the next request of a tagged page renders with the new value (tested with the in-memory repositories and the tag revalidator).
- [ ] AC-020 `[auto]`: When a read function returns `unavailable` or `invalid_document`, or a required document (studio settings, a page text, a published policy) is `not_found`, a page not yet cached answers with the site's error page in the request's language and status 500 (Next.js gives a page no way to choose its status; amended at plan approval), and the answer is not cached; the next request reads again. The log line holds the document type and the error code, and no content, key or endpoint secret.
- [ ] AC-033 `[auto]`: In development (`NODE_ENV` is `development`), every read of `site/content.ts` reads the database on each call, so a document changed directly in the database shows on the next request with no restart. In production, every cached read is stored with its AC-013 tags and an expiry of 3600 seconds. (Amended 2026-12-05 at Verify, D8.)

### US-005: Public read routes

**As a** developer of a later feature or an outside client
**I want to** read the public content as JSON
**So that** the same data is available outside the pages, with nothing private in it

**Requirements:** F-07 API layer (thin route handlers in `web/app/api/*`, public reads; no change routes until F-08); D4

#### Acceptance Criteria

- [ ] AC-021 `[auto]`: `GET /api/studio` (the studio settings: name, email, owner's first name, site address, phone, Instagram handle, service area), `GET /api/pages/<id>` (a page text in both languages), `GET /api/policies/<id>` (the current published version: id, version, legal review, title and body in both languages, published at) and `GET /api/policies/<id>/<version>` (a published or retired version) answer 200 with JSON, each built only by calling its read function. An unknown id or version, or a draft, answers 404. `GET /api/services` and `GET /api/portfolio/featured` (F-06) answer as before, now from the repositories.
- [ ] AC-022 `[auto]`: Every route under `web/app/api/` added or changed by F-07 answers methods other than `GET` and `HEAD` with 405 (no route changes content in F-07), sends a `Cache-Control` header that lets a browser cache the response, answers 503 with a JSON error code (and no detail) when its read function returns `unavailable` or `invalid_document`, and returns no field beyond those listed in AC-021.

### US-006: The seed script loads the launch content

**As a** developer (and the owner, once the site is deployed)
**I want to** load the F-06 launch content into an empty database with one command
**So that** the site has its content on the emulator and on the develop database, and the content files leave the site's code

**Requirements:** F-07 seed script (loads the F-06 Markdown files, `STUDIO`, `SERVICE_AREA`, `LAUNCH_SERVICES`, `DEFAULT_PRICING_SETTINGS` and the featured photos once); the content files and in-memory launch data leave the site's code (kept as test fixtures); D2, D3

#### Acceptance Criteria

- [ ] AC-023 `[auto]`: The seed script in `server` (`npm run seed -w @wcs/server`) creates the three containers of D7 if they are missing, then writes, through the change functions, the studio settings (from `STUDIO` and `SERVICE_AREA`), the six page texts, the eight policies as `v0.1` `published` with `legalReview: pending`, the launch services and the pricing settings, and the six featured photos. Every document it writes passes `core`'s validation; the English and Spanish texts are those of the F-06 files.
- [ ] AC-024 `[auto]`: Run on repositories that already hold some documents (for example a changed phone and an edited FAQ), the seed creates only the missing ones, leaves the others unchanged, and reports how many it created and kept per document type; run twice on an empty store, the second run creates nothing.
- [ ] AC-025 `[auto]`: After F-07, `source/apps/web/content/` no longer exists, and `STUDIO`, `SERVICE_AREA`, `LAUNCH_SERVICES`, `DEFAULT_PRICING_SETTINGS` and `FEATURED_PHOTOS` are not imported by any file of `web` or by `server`'s read functions: the launch content lives in `server`'s seed data, which the seed script and the tests use as fixtures. A test fails naming any page or component that reads launch content directly.
- [ ] AC-026 `[auto]`: The seed reads its connection from the AC-009 factory and prints the endpoint's host and the counts, never a key or the documents' content; with no `COSMOS_ENDPOINT` it stops with an error naming the variable.
- [ ] AC-027 `[device]`: With the emulator running and `.env.local` filled as the Setup section of `CLAUDE.md` says, `npm run seed -w @wcs/server` then `npm run dev -w @wcs/web` shows the home, services, about, FAQ, contact and a policy page in both languages with the same content as before F-07; after the phone in the studio settings document is changed in the emulator's data explorer and the page is reloaded (no restart; D8), the contact page and the footer show the new phone.

### US-007: Infrastructure for the content containers

**As a** developer
**I want to** have the content containers and the `web` app's database settings declared in Bicep
**So that** a deployment gives the develop environment its database with no hand-made step

**Requirements:** F-07 `infra` (the containers and the `web` identity's data role)

#### Acceptance Criteria

- [ ] AC-028 `[auto]`: `infra/modules/cosmos.bicep` declares the `content`, `catalog` and `portfolio` containers of D7 in the `wcs` database, with their partition keys and no throughput of their own (they share the database's 1000 RU/s); the compiled template test (F-03) checks the names, partition keys and the absence of container throughput, and that the account's free-tier, throughput limit and keys-off settings are unchanged.
- [ ] AC-029 `[auto]`: The `web` container app receives `COSMOS_ENDPOINT` and `COSMOS_DATABASE` from the Cosmos DB module's outputs and `AZURE_CLIENT_ID` of its own identity, and no `COSMOS_KEY`; the `web` identity keeps the data-plane "Cosmos DB Built-in Data Contributor" role on the account (F-03), checked by the template test.
- [ ] AC-030 `[device]`: After the first deployment to the develop environment, running the seed against the develop database and opening the live home, contact and one policy page shows the seeded content; `infra/README.md` gives the seed step of the runbook.

### US-008: Documentation of the new source of content

**As a** developer
**I want to** have the documents describe where content now lives and how to run the database locally
**So that** the next features and the owner follow the same path

**Requirements:** F-07 short interface labels stay in `messages/*.json`; architecture decision 30; D1

#### Acceptance Criteria

- [ ] AC-031 `[auto]`: `architecture.md` §5 (Database client) says that local runs use the Cosmos DB emulator and tests the in-memory repositories (replacing "the emulator is not needed"), and lists `@azure/cosmos` and `@azure/identity`; `policies.md` points to the policy versions in the database instead of the content files; `CLAUDE.md` no longer names `source/apps/web/content/` and its Setup section gives the emulator's start command, the `.env.local` variables and the seed command. A test checks these statements.
- [ ] AC-032 `[auto]`: The labels the pages add around the content (section headings, buttons, the legal review banner, placeholders, the version line) still come from `messages/en.json` and `messages/es.json`, and the F-05 message checks pass; no label moves into the database.

---

## Requirement Coverage

| Requirement | Covered by |
|---|---|
| F-07 studio settings in the database (name, email, phone, Instagram, owner's first name, site address, service area) | AC-001, AC-002, AC-011, AC-012, AC-015, AC-021, AC-023 |
| F-07 page texts (home, services notes, about, FAQ, prepare, contact; Markdown, en and es in one document) | AC-001, AC-011, AC-012, AC-015, AC-021, AC-023 |
| F-07 policies as versions (draft, published, retired; published never edited; a change is a new version; a signed text stays readable) | AC-001, AC-003, AC-004, AC-005, AC-011, AC-012, AC-016, AC-017, AC-021 |
| F-07 services and pricing settings in the database | AC-005, AC-011, AC-012, AC-015, AC-021, AC-023 |
| F-07 featured portfolio photos in the database | AC-001, AC-011, AC-012, AC-015, AC-021, AC-023 |
| F-07 data layer: Zod schemas in `core` | AC-001, AC-002, AC-003, AC-004 |
| F-07 data layer: one repository per type in `server`, the only SDK user, with an in-memory implementation | AC-005, AC-006, AC-007, AC-008, AC-009, AC-010 |
| F-07 API layer: read and change functions in `server`, the only callers of the repositories | AC-011, AC-012, AC-014 |
| F-07 API layer: changes validated by `core`, written, and revalidate the affected pages | AC-012, AC-013, AC-019 |
| F-07 API layer: thin route handlers, public reads; changes not reachable until F-08 | AC-021, AC-022 |
| F-07 presentation layer: pages call the read functions directly, never a repository or the SDK, enforced by lint | AC-015, AC-018 |
| F-07 pages rendered on the first request and cached, revalidated on change; the build needs no database | AC-019, AC-020 |
| F-07 seed script loads the F-06 launch content once | AC-023, AC-024, AC-026, AC-027, AC-030 |
| F-07 content files and in-memory launch data leave the site's code (kept as test fixtures) | AC-025 |
| F-07 short interface labels stay in `messages/*.json` | AC-032 |
| F-07 `infra`: the containers and the `web` identity's data role | AC-028, AC-029, AC-030 |
| D1 local emulator, in-memory tests, key only for the emulator | AC-009, AC-010, AC-027, AC-031 |
| D2 published versions with a legal review flag | AC-001, AC-004, AC-016, AC-023 |
| D3 seed creates missing documents only | AC-024 |
| D4 no change routes until F-08 | AC-022 |
| D5 a failed read keeps the cached page, else an error | AC-020, AC-022 |
| D6 images stay files | AC-001, AC-023 |
| D8 fresh reads in development, one-hour expiry in production | AC-033 |
| D7 three containers | AC-005, AC-007, AC-023, AC-028 |
