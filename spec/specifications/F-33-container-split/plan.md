# Implementation Plan — One container per entity (F-33)

Each task is **one implement → review → test → commit cycle** and produces exactly one commit. Rules for tasks:

- **Small:** about 50–200 changed lines, one clear purpose (the size guard was waived by the user for F-14 only; it applies here, and a task over 400 changed lines is split).
- **Green:** the repository builds and all tests pass after the task.
- **Tests travel with the code:** in the same task.
- **Ordered:** a task never depends on a later task.
- **Traceable:** each task names the acceptance criteria it covers.

## Tasks

- [ ] T001 [Docs] Record the F-33 decisions before code depends on them: `architecture.md` §3 (the container of each entity: `Service` in `services`, `PricingSettings` and `StudioSettings` in `settings`, `Referrer`, `ReferralShare` and `Payout` in `referrers`, `HolidayDate` in `holidays`, `Booking` in `bookings`; the other entities keep `content` and `portfolio`; every `catalog` mention for these entities replaced), §4 "Database" (the seven containers, partition keys and the shared throughput) and §6 new decision 40 (F-33 D1–D7, replaces F-07 D7); update the document tests that assert the old `catalog` wording (F-12 AC-002 and the others of `documents.test.ts`) — `spec/documents/architecture.md`, `source/scripts/test/documents.test.ts` — covers AC-015
- [ ] T002 [Server] The container map and the Cosmos DB repositories: `COSMOS_CONTAINERS` has one entry per container (`content`, `portfolio`, `services`, `bookings`, `referrers`, `settings`, `holidays`) with its partition key and the document types it holds (D1, D5), a helper that gives a document type its container and refuses a type that is in no container or in two with a typed error; `stored(...)` and every Cosmos repository (services, pricing and studio settings, referrers, shares, payouts, holiday dates, bookings) use the container of their type, the services replace-all stays one batch in the `service` partition of `services`, the holiday date's conditional replace and the booking queries work in `holidays` and `bookings`, `ensureContainers` creates the seven; the Cosmos fake tests assert the container id of every call (the tests that say `catalog` are updated) and the contract suites pass unchanged on the in-memory and the fake — `source/packages/server/src/repositories/cosmos/sdk.ts`, `source/packages/server/src/repositories/cosmos/documents.ts`, `source/packages/server/src/repositories/cosmos/policy-versions.ts`, `source/packages/server/src/repositories/cosmos/factory.ts`, `source/packages/server/test/repositories-cosmos.test.ts`, `source/packages/server/test/repositories-cosmos-policies.test.ts`, `source/packages/server/test/cosmos-containers.test.ts` — covers AC-001, AC-002, AC-003, AC-004, AC-005, AC-006
- [ ] T003 [Server] The seed and the leftovers: the seed creates the seven containers and writes each document type into its container (rerunning creates nothing twice and overwrites no edit), `seed/launch.ts` and its comments follow the new names, the comments and messages that say a document type is stored in `catalog` are corrected, and a test searches the sources of `server` and `web` for the container name `catalog` (the F-04 product catalog and the email catalog keep the word) — `source/packages/server/src/seed/launch.ts`, `source/packages/server/src/seed/seed.ts`, `source/packages/server/src/repositories/types.ts`, `source/packages/server/test/seed.test.ts`, `source/packages/server/test/no-catalog-container.test.ts` — covers AC-010, AC-011, AC-013, AC-017
- [ ] T004 [Infra] Bicep: `infra/modules/cosmos.bicep` declares the seven containers with their partition keys, none with throughput of its own and no `catalog`; the infra tests are updated (F-07 AC-028 now lists the seven), a test reads the container ids and partition keys from the compiled template and from `COSMOS_CONTAINERS` and asserts they are equal, and the throughput limit, the keys-off setting and the account-scoped data role are asserted unchanged — `infra/modules/cosmos.bicep`, `source/scripts/test/infra/cosmos.test.ts`, `source/scripts/test/infra/containers-match.test.ts` — covers AC-007, AC-008, AC-009
- [ ] T005 [Docs] The runbook and the setup: `infra/README.md` ("Seed the database" step) and `CLAUDE.md` name the seven containers where they named three and say how to delete the old `catalog` container of an earlier emulator (Data Explorer at `http://localhost:1234`, or re-create the emulator container); the repository tests that assert those sections are updated; the manual checklist for AC-012 and AC-014 — `infra/README.md`, `CLAUDE.md`, `source/scripts/test/documents.test.ts`, `spec/specifications/F-33-container-split/checklist.md` — covers AC-012, AC-014, AC-016

## Rationale

- **Docs first (T001):** the container of each entity and the replacement of F-07 D7 are architecture decisions, recorded before code depends on them (`general.md` Architecture); the document tests that name `catalog` change in the same task so the check stays green.
- **The map and the repositories together (T002):** the container of a type is named once, in `COSMOS_CONTAINERS`, so changing the map and every repository that reads it is one change; splitting them would leave the code pointing at containers that do not exist. If the diff passes 400 lines the implementer stops and proposes a split (for example the Cosmos fake tests apart).
- **No behaviour change (D6):** `core`, the in-memory repositories, the change and read functions, the routes and the pages are not touched; the contract suites and the whole suite are the proof (AC-006, AC-013).
- **Seed and leftovers after the repositories (T003):** the seed writes through the change functions and needs the new map; the search test for `catalog` runs once nothing should use it.
- **Bicep after the code (T004):** the tie test compares the compiled template with the map, so both exist first; no `infra` change is needed for access (the role is at account scope) or throughput.
- **Runbook and checklist last (T005):** they describe the final state; AC-012 and AC-014 (device) are checked with the emulator after T005.
- **No migration (D3):** nothing is deployed; the runbook only tells a developer to delete the old emulator container. **Before F-32 (D7).**
- **Prerequisites:** F-03 (Bicep and its tests), F-07, F-11, F-12, F-13 and F-14 (repositories and contract suites) are ✅ Complete.

## Layer Tags

| Tag | Scope |
|-----|-------|
| `[Build]` | Project setup, manifests, scripts |
| `[Docs]` | Documentation changes required by the feature |
| `[Server]` | `source/packages/server`: repositories, seed |
| `[Infra]` | `infra/`: Bicep templates and their tests |
