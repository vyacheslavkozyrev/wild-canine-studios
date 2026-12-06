# Progress — Content in the database (F-07)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-05 | Approved by the user: 32 criteria (29 auto, 3 device); decisions D1–D7; dependency F-03 (Verify blocked on Azure) overridden by the user |
| UX       | ➖ Not needed | 2026-12-05 | No new screens: the F-06 pages keep their look; editing screens are F-08 |
| Plan     | ✅ Complete | 2026-12-05 | Approved by the user; 23 tasks; `@azure/cosmos` and `@azure/identity` approved; AC-020 amended (status 500) |
| Build    | ✅ Complete | 2026-12-05 | 27 of 27 tasks committed |
| Verify   | ✅ Complete | 2026-12-05 | 30 of 30 auto criteria pass (3102 tests); manual AC-010 and AC-027 pass; AC-030 deferred by the user until the first deployment (Azure expected 2026-12-08) |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | F-07 decisions recorded in `architecture.md` §5 and decision 30 | 0 findings | 2479 passed (81 files) |
| T002 | Studio settings and page text document schemas in `core` | 0 blockers, 0 warnings; 1 suggestion deferred to T008 | 2543 passed (82 files) |
| T003 | Policy version schema and draft/publish/retire rules in `core` (692 lines, accepted by the user) | 0 blockers, 2 warnings and 1 suggestion fixed; 1 suggestion deferred to T004 | 2629 passed (83 files) |
| T004 | Service, pricing settings and portfolio photo documents; shared schema helpers | 0 blockers, 0 warnings, 2 suggestions fixed | 2691 passed (84 files) |
| T005 | Repository interfaces, in-memory repositories and contract suites for the five simple types (474 lines, accepted by the user) | 1 warning and 3 suggestions fixed | 2717 passed (85 files) |
| T006 | Policy version repository: interface, in-memory implementation, contract suite | 2 warnings and 1 suggestion fixed | 2732 passed (85 files) |
| T007 | Add @azure/cosmos and @azure/identity to server; lint rules for the SDK and the repositories | 1 warning and 2 suggestions fixed; 1 suggestion deferred to T021 | 2769 passed (85 files) |
| T008 | Cosmos DB repositories for the five simple types, tested with a fake container | 1 warning and 1 suggestion fixed; 1 suggestion deferred | 2801 passed (86 files) |
| T009 | Cosmos DB policy version repository; publish as one transactional batch | 1 warning fixed; 2 suggestions deferred (plan test path updated at commit) | 2823 passed (87 files) |
| T010 | Repository factory from the environment, emulator-only contract run, .env.example | 1 blocker (emulator guard) and 2 suggestions fixed; 2 suggestions deferred | 2840 passed (88 files) |
| T011 | Read functions with typed errors, cache tags, policyVersionForSignature | 0 findings fixed; 1 suggestion deferred to T012 | 2877 passed (89 files) |
| T012 | Change functions: core validation, updatedAt, tag revalidation | 1 warning and 1 suggestion fixed; 1 suggestion deferred to F-08 | 2896 passed (90 files) |
| T013 | Launch content moved to server seed data; launchDocuments(); web loader reads through it | 2 suggestions fixed; 2 notes deferred (standalone tracing for T015; plan line amended) | 2927 passed (91 files) |
| T014 | Seed script: creates missing launch documents only, prints host and counts | 1 warning and 4 suggestions fixed; 2 deferred (half-seeded policy; laptop credential for T022) | 2933 passed (92 files) |
| T015 | Rendering on demand, cached content access with tags, error page, 404 rewrites (731 lines, accepted by the user) | 1 warning and 3 suggestions fixed; 1 suggestion deferred to T020 | 2957 passed (93 files) |
| T016 | Studio settings from the database in the frame, contact, metadata, structured data, sitemap and robots; global error page | 1 suggestion fixed | 2962 passed (93 files) |
| T017a | Catalog values (with studio email and radius) and text loaders from the database | 2 suggestions fixed | 2961 passed (93 files) |
| T017b | Home and services texts and the best photos from the database | 3 suggestions fixed | 2965 passed (93 files) |
| T017c | /api/services and /api/portfolio/featured from the database, 503 on a failed read | 1 warning and 1 suggestion fixed | 2970 passed (93 files) |
| T017d | Remove F-06's readers; FEATURED_PHOTOS into the seed data | 1 warning and 2 suggestions fixed | 2966 passed (92 files) |
| T018 | About, FAQ (with What to prepare) and contact texts from the database | 1 warning and 1 suggestion fixed | 2977 passed (92 files) |
| T019 | Policy pages from published versions; legal review banner; 404 with no published version; F-06 policy loader removed (473 lines, accepted by the user) | 2 suggestions fixed | 2971 passed (92 files) |
| T020 | Public read routes: /api/studio, /api/pages/[id], /api/policies/[id], /api/policies/[id]/[version] | 2 warnings and 1 suggestion fixed; 1 suggestion deferred | 2995 passed (93 files) |
| T021 | web/content removed, seed tracing removed, presentation lint rule, launch-content check (896 lines, accepted by the user) | 1 warning and 2 suggestions fixed; 2 suggestions deferred | 3055 passed (95 files) |
| T022 | Cosmos DB containers, web database settings, seed step in the runbook; COSMOS_AUTH=azure-cli opt-in for the seed | 1 warning and 2 suggestions fixed | 3062 passed (95 files) |
| T023 | Documents follow the content: CLAUDE.md Setup (emulator, .env.local, seed), policies.md, features.md, architecture decision 10 | 1 warning fixed | 3083 passed (96 files) |
| T024 | Fresh reads in development, one-hour expiry in production (D8); AC-027 checklist and wording updated | 2 warnings and 2 suggestions fixed | 3102 passed (96 files) |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T002 `source/packages/core/src/content-documents.ts:91` (`closedObject`): the strict studio settings schema refuses Cosmos DB's system properties (`_rid`, `_self`, `_etag`, `_attachments`, `_ts`) as `unknown_field`, so a document read back from Cosmos DB would fail the check. Not changed in `core` (storage metadata is the adapter's concern); T008 must strip those properties before calling `validateStudioSettingsDocument`, and its fake container should return them. **Done in T008** (`repositories/cosmos/documents.ts`).
- T008 `source/packages/server/src/repositories/cosmos/documents.ts:131` (`byId` and the three list comparators): duplicated from `repositories/memory.ts`; share them in a later task, deferred to keep T008 under the 400-line guard.
- T009 `source/packages/server/test/repositories-cosmos-policies.test.ts:1`: the plan names `server/test/repositories-cosmos.test.ts` for T009's tests; they sit in their own file, which keeps both files readable. Not moved (the plan's file name is the plan's to change); amend the T009 line when the plan is next touched.
- T014 `source/packages/server/src/seed/seed.ts:96` (policy seed): if the draft is created and the publish then fails, the next run keeps the policy as a draft only, so the site has no published version of it. Not changed: publishing an existing draft would overwrite the photographer's state against D3 and the T014 test; the error names the policy, and F-08's publish (or the emulator's data explorer) recovers it.
- T022 `source/packages/server/src/repositories/cosmos/factory.ts:96` (`ManagedIdentityCredential`): outside Azure there is no managed identity endpoint, so `npm run seed` against the develop database cannot sign in from a developer machine. T022 must give a credential that works from a laptop (for example the Azure CLI sign-in with a Cosmos DB data role) or run the seed from inside Azure; not changed here (the factory is T010's, and D1 allows only the managed identity in Azure). **Resolved in T022**: `COSMOS_AUTH=azure-cli` selects `AzureCliCredential`, only when set explicitly (refused beside `COSMOS_KEY`, any other value refused naming the variable); the web app's Bicep never sets it; `infra/README.md` step 8 grants the operator the account-scoped Data Contributor role for the run and removes it after.
- T015 `source/apps/web/app/[locale]/policies/[policy]/page.tsx:27` (`policyPage`): `/api/policies/<id>` reaches the policy page with the language `api` and answers 404 with the script-filled document, not the server-rendered global 404 page. Not rewritten in `next.config.ts`: T020's dynamic `/api/policies/[id]` route takes these addresses, and an `afterFiles` rewrite would win over it. **Done in T020**: `app/api/policies/[id]/route.ts` answers these addresses (a static `api` segment wins over `[locale]`), and the page's comment is removed.
- T012 `source/packages/server/src/content/change.ts:139` (`saveService`): with no pricing settings stored it returns a bare `not_found` with no path, so a caller cannot tell it from another missing document; give it a path such as `["pricingSettings"]` when F-08 shows the error. Deferred to keep T012 under the 400-line guard. T014 must seed the pricing settings before the services.
- T011 `source/packages/server/test/content-read.test.ts:222` (cache tags test): asserts only `pageTag` and `policyTag`, not `STUDIO_TAG`, `CATALOG_TAG` and `PORTFOLIO_TAG`; deferred because the added assertion took T011 over the 400-line guard. T012's tag table (change → tags) covers them.
- T009 `source/packages/server/src/repositories/cosmos/policy-versions.ts:86` (`unavailable`): repeats the failure shape of `fail` in `documents.ts`; expose `fail` from `stored()` in a later task, deferred to keep T009 under the 400-line guard.
- T010 `source/packages/server/test/cosmos/contracts.cosmos.ts:23` (`fresh`): each contract test creates a database on the emulator and none is deleted; they vanish when the `--rm` container stops, but pile up in a long-running emulator. Delete them in an `afterAll` once the factory exposes the client or a `dispose`; deferred to keep T010 under the 400-line guard.
- T010 `source/packages/server/src/repositories/cosmos/factory.ts:52` (`cosmosSettingsFromEnv`): an endpoint with a scheme other than `http:` or `https:` (`localhost:8081` parses as a URL with an empty host) is accepted and fails only on the first request; refuse it with `COSMOS_ENDPOINT is not a URL`. Deferred to keep T010 under the 400-line guard.
- T013 `source/packages/server/src/seed/launch.ts:33` (`SEED_CONTENT_DIR`): Turbopack resolves `import.meta.url` to the source path, so the build's prerender reads the seed files, but the standalone output does not contain `server/seed/content/` (checked: pages are prerendered and `/api/*` answer 200 with no seed files). Once T015 renders `[locale]` on demand, any page still calling `loadContent()` without a root would fail at runtime until T016–T019 switch it; T015 must not ship a page on the loader (or trace the folder with `outputFileTracingIncludes`). **Done in T021**: no `web` file outside its tests reads the seed folder (`web/test/launch-content.test.ts`), and the `outputFileTracingIncludes` entry T015 added is removed from `next.config.ts`.
- T020 `source/apps/web/app/api/public-endpoint.ts:50` (`isPolicyId`): the same guard is written again in `app/[locale]/policies/[policy]/page.tsx:21`; export one guard from `core` beside `POLICY_IDS`. Deferred to keep T020 under the 400-line guard.
- T021 `source/eslint.config.mjs:51` (`repositoryNames`): an `importNamePattern` sees static imports and re-exports only, so `const { createMemoryRepositories } = await import("@wcs/server")` in a page passes the presentation rule (the dynamic import of the package itself is allowed for server components). A `no-restricted-syntax` selector on a destructured `await import("@wcs/server")` would close it; deferred as no code uses dynamic imports of `@wcs/server` and the plan's rule names static imports.
- T021 `source/eslint/no-own-api.mjs:7` (`addressStart`): only an address that starts with `/api` is caught; an absolute address of the site's own origin (`${origin}/api/...`) or one built in a variable passes. Deferred: the site's origin is not known to the lint rule, and recognising it would risk false positives on outside URLs.
- T013 `source/packages/core/src/*`: `STUDIO`, `SERVICE_AREA`, `LAUNCH_SERVICES`, `DEFAULT_PRICING_SETTINGS` stay in `core` and `launch.ts` imports them (the orchestrator's allowed fallback, keeping T013 under the 400-line guard); the plan line says they move. AC-025's import check is T021's. **Done in T021**: `web/test/launch-content.test.ts` fails naming any `web` file outside its tests, or any read function of `server`, that uses one of these names.

---

- T012 (from T004): `validateServiceDocument` checks the shape only; the change function that saves a service must also call `validateService(input, settings)` (the price covers the deposit).
- T013 (from T002): the studio settings schema refuses unknown fields; `SERVICE_AREA.travelFeeCents` is not part of the document and must be left out of the seed document.
- T017 (from T016): `web/site/catalog-values.ts:40` still fills the `email` and `radiusMiles` value fields from `STUDIO` and `SERVICE_AREA`, so a page text with them shows the launch values after the settings change; the plan gives the file to T017, which must read them from `studioSettings()` with the pricing settings (AC-015).

- T003 `source/packages/core/src/policy-versions.ts:75-92` (`missingOr`, `text`, `markdown`, `time`): the same schema helpers are written again in `content-documents.ts`. Not moved now: sharing them means a new internal module outside T003's planned files (exporting them from `content-documents.ts` would add them to `core`'s public API); T004 needs them too, so extract them there into one module not exported from `index.ts`. **Done in T004** (`core/src/document-schema.ts`).
- T007 `source/packages/server/src/index.ts:4-6`: the package entry re-exports the repository interfaces and the in-memory implementations (T005), so `web` and `jobs` can still reach a repository through `@wcs/server`, which the T007 lint rules (deep paths and relative paths only) do not catch. Not changed: the re-export is T005's planned design and narrowing it touches files outside T007; the task that wires the read functions into `web` (T014 or later) should move the in-memory repositories to a test-only entry or restrict those names with `no-restricted-imports` `importNames`. **Done in T021 for `web`**: `eslint.config.mjs` (`repositoryNames`) forbids the in-memory and Cosmos DB repository factories, `repositoriesFromEnv`, `cosmosSettingsFromEnv` and the seed names from `@wcs/server` in every `web` file except `web/test/**` and `web/site/content.ts`. `jobs` is not covered: it has no content code yet; the feature that first wires a job to the content should add the same `names` to the `jobs` boundary.

---

## Test Results

_Criteria coverage matrix and manual checklist outcome._

Verify run 2026-12-05 on `main` at `cec08d9` (re-run after the Verify amendment: D8, AC-033, T024): `source/scripts/task-check.sh` exit 0 (type check, lint, format check, tests, build); `PASS — tests: 96 files, 3102 passed`, 0 failed, 0 skipped. Covering tests found by the name `F-07 AC-###` in the per-test results of `vitest run --reporter=json` (counts in brackets; a test naming several criteria, such as `F-07 AC-011 AC-017`, counts for each).

| Criterion | Tag | Covering tests | Result |
| --------- | --- | -------------- | ------ |
| AC-001 | auto | `source/packages/core/test/catalog-documents.test.ts` (9); `source/packages/core/test/content-documents.test.ts` (13); `source/packages/core/test/policy-versions.test.ts` (14) | Pass |
| AC-002 | auto | `source/packages/core/test/catalog-documents.test.ts` (53); `source/packages/core/test/content-documents.test.ts` (51); `source/packages/core/test/policy-versions.test.ts` (29) | Pass |
| AC-003 | auto | `source/packages/core/test/policy-versions.test.ts` (35) | Pass |
| AC-004 | auto | `source/packages/core/test/policy-versions.test.ts` (8) | Pass |
| AC-005 | auto | `source/packages/server/test/repositories-cosmos-policies.test.ts` (15); `source/packages/server/test/repositories-cosmos.test.ts` (20); `source/packages/server/test/repositories-memory.test.ts` (37) | Pass |
| AC-006 | auto | `source/packages/server/test/repositories-cosmos-policies.test.ts` (13); `source/packages/server/test/repositories-cosmos.test.ts` (20); `source/packages/server/test/repositories-memory.test.ts` (38) | Pass |
| AC-007 | auto | `source/packages/server/test/repositories-cosmos-policies.test.ts` (8); `source/packages/server/test/repositories-cosmos.test.ts` (12) | Pass |
| AC-008 | auto | `source/scripts/test/lint-boundaries.test.ts` (18) | Pass |
| AC-009 | auto | `source/packages/server/test/repository-factory.test.ts` (18) | Pass |
| AC-010 | device | Supporting: `source/packages/server/test/repository-factory.test.ts` (2); manual: `checklist.md` | Pass (user, 2026-12-05: seed created 25, re-run created 0; `test:cosmos` 34 of 34 on the local emulator) |
| AC-011 | auto | `source/packages/server/test/content-read.test.ts` (36) | Pass |
| AC-012 | auto | `source/packages/server/test/content-change.test.ts` (11) | Pass |
| AC-013 | auto | `source/packages/server/test/content-change.test.ts` (8); `source/packages/server/test/content-read.test.ts` (1) | Pass |
| AC-014 | auto | `source/scripts/test/lint-boundaries.test.ts` (20) | Pass |
| AC-015 | auto | `source/apps/web/test/about-faq.test.tsx` (11); `source/apps/web/test/catalog-values.test.ts` (1); `source/apps/web/test/contact-page.test.tsx` (6); `source/apps/web/test/home-sections.test.tsx` (5); `source/apps/web/test/home.test.tsx` (4); `source/apps/web/test/services-page.test.tsx` (4); `source/apps/web/test/studio-settings.test.tsx` (3) | Pass |
| AC-016 | auto | `source/apps/web/test/content-access.test.ts` (3); `source/apps/web/test/policy-page.test.tsx` (36) | Pass |
| AC-017 | auto | `source/packages/server/test/content-read.test.ts` (1) | Pass |
| AC-018 | auto | `source/scripts/test/lint-boundaries.test.ts` (58) | Pass |
| AC-019 | auto | `source/apps/web/test/content-access.test.ts` (7); `source/apps/web/test/render-mode.test.ts` (8); `source/apps/web/test/stub-routes.test.tsx` (1) | Pass |
| AC-020 | auto | `source/apps/web/test/content-access.test.ts` (5); `source/apps/web/test/studio-settings.test.tsx` (3) | Pass |
| AC-033 | auto | `source/apps/web/test/content-access.test.ts` (18); `source/scripts/test/infra/dockerfile.test.ts` (1) | Pass |
| AC-021 | auto | `source/apps/web/test/api-content.test.ts` (11); `source/apps/web/test/api-portfolio.test.ts` (2); `source/apps/web/test/api-services.test.ts` (2); `source/packages/core/test/policy-versions.test.ts` (1) | Pass |
| AC-022 | auto | `source/apps/web/test/api-content.test.ts` (12); `source/apps/web/test/api-portfolio.test.ts` (2); `source/apps/web/test/api-services.test.ts` (3) | Pass |
| AC-023 | auto | `source/packages/server/test/seed-launch.test.ts` (30); `source/packages/server/test/seed.test.ts` (2) | Pass |
| AC-024 | auto | `source/packages/server/test/seed.test.ts` (2) | Pass |
| AC-025 | auto | `source/apps/web/test/launch-content.test.ts` (14); `source/packages/server/test/seed-content.test.ts` (47); `source/packages/server/test/seed-launch.test.ts` (2) | Pass |
| AC-026 | auto | `source/packages/server/test/seed.test.ts` (2) | Pass |
| AC-027 | device | manual: `checklist.md` | Pass (confirmed by the user) |
| AC-028 | auto | `source/scripts/test/infra/cosmos.test.ts` (2) | Pass |
| AC-029 | auto | `source/scripts/test/infra/cosmos.test.ts` (1); `source/scripts/test/infra/web.test.ts` (1) | Pass |
| AC-030 | device | Supporting: `source/scripts/test/infra/runbook.test.ts` (1); manual: `checklist.md` | Deferred by the user until the first deployment |
| AC-031 | auto | `source/scripts/test/documents.test.ts` (18) | Pass |
| AC-032 | auto | `source/apps/web/test/messages.test.ts` (3) | Pass |

Automated: 30 of 30 `[auto]` criteria covered by passing tests, no gaps. Scope: every item of the F-07 entry in `spec/documents/features.md` maps to at least one criterion (Requirement Coverage in `stories.md`).

Manual: 3 `[device]` criteria in `checklist.md`: AC-010 PASS and AC-027 PASS (user's results); AC-030 deferred by the user until the first deployment to the develop environment (Azure expected 2026-12-08).

---

## Amendments

### Amendment — 2026-12-05
**Changed**: `stories.md` AC-020 and D5
**Reason**: Next.js 16 gives a page no way to choose its HTTP status when rendering fails; its error boundary answers 500. Approved by the user with the plan.
**Impact**: AC-020 now requires status 500 (not cached) for a page; the API routes keep 503 (AC-022). No task changes.

### Amendment — 2026-12-05 (T003 size)
**Changed**: size guard for T003 only
**Reason**: T003's staged change is 692 lines (421 of them table-driven tests) against the 400-line guard; the user accepted it as one task instead of splitting.
**Impact**: none; T003 is reviewed and committed as one task.

### Amendment — 2026-12-05 (T005 size)
**Changed**: size guard for T005 only
**Reason**: review added two tests (samples valid by their schemas, ordering ties), taking T005 from 391 to 474 lines; the user accepted it as one task.
**Impact**: none.

### Amendment — 2026-12-05 (T015 size and scope)
**Changed**: size guard for T015 only; T015 scope
**Reason**: T015 is 683 changed lines against the 400-line guard; the user accepted it as one task. It also adds `afterFiles` rewrites in `next.config.ts` (unknown language segments, plain `/api`, unknown policy ids → `app/global-not-found.tsx`) so F-05 AC-022's server-rendered 404 still holds once `[locale]` renders on demand, and traces `server/seed/content/` into the standalone output until T021.
**Impact**: none on later tasks; T021 removes the tracing include.

### Amendment — 2026-12-05 (T017 split)
**Changed**: `plan.md` — T017 split into T017a (catalog values and text loaders), T017b (home and services texts, best photos), T017c (the two endpoints), T017d (remove F-06's readers); 26 tasks
**Reason**: T017 as one task was 941 changed lines (removing `readers()` reaches the about, FAQ and contact pages and about 12 test files); the user chose the split.
**Impact**: Build continues with T017a; the criteria covered are unchanged.

### Amendment — 2026-12-05 (T019 size)
**Changed**: size guard for T019 only
**Reason**: T019 is 464 changed lines (about 190 of them deleting F-06's policy loader and its sample files); the user accepted it as one task.
**Impact**: none.

### Amendment — 2026-12-05 (T021 size)
**Changed**: size guard for T021 only
**Reason**: T021 is 896 changed lines (about 200 of them the old loader, which git does not detect as a move, plus the deleted fixtures); the user accepted it as one task.
**Impact**: none.

### Amendment — 2026-12-05 (Verify: caching of direct edits)
**Changed**: `stories.md` D8 and AC-033; `plan.md` T024; 27 tasks
**Reason**: during AC-027 the owner edited the About text in the emulator's data explorer and the site kept showing the cached text across restarts (the Next.js data cache persists in `.next/dev/cache/fetch-cache`); only a change function's revalidation refreshes it. The user chose: no cache in development, and a one-hour expiry in production besides on-demand revalidation.
**Impact**: Build reopens for T024; Verify re-runs afterwards. AC-010 already passed on the emulator (seed 25 created, re-run 0 created; `test:cosmos` 34 of 34).

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```
