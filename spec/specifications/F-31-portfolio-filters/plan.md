# Implementation Plan — Portfolio filters managed in the admin area (F-31)

Each task is **one implement → review → test → commit cycle** and produces exactly one commit. Rules for tasks:

- **Small:** about 50–200 changed lines, one clear purpose.
- **Green:** the repository builds and all tests pass after the task.
- **Tests travel with the code:** in the same task.
- **Ordered:** a task never depends on a later task.
- **Traceable:** each task names the acceptance criteria it covers.

The screens are in `spec/design/features/F-31-portfolio-filters/` (approved 2026-12-08); UI tasks build them.

## Tasks

- [x] T001 [Core] Portfolio filter list: document schema (one singleton document holding the ordered filters: key, English and Spanish name), list rules (1–12 filters, name 1–40 characters, unique per language, unique keys), key generator, and pure add / rename / reorder / remove functions (remove refused while a photo uses the key, and for the last filter) — `source/packages/core/src/portfolio-filters.ts`, `source/packages/core/src/index.ts`, `source/packages/core/test/portfolio-filters.test.ts` — covers AC-001, AC-002, AC-010 (rules)
- [x] T002 [Core] Photos hold filter keys: the photo schema takes distinct non-empty keys instead of the fixed enum; add `checkPhotoFilters` (every key in the list, at least one) and `parseFilterChoice(value, list)`; the selections keep their behaviour. The old `PORTFOLIO_FILTERS` and `parseFilter` stay until T012 and T013 stop using them — `source/packages/core/src/catalog-documents.ts`, `source/packages/core/src/portfolio.ts`, `source/packages/core/test/portfolio.test.ts` — covers AC-003
- [x] T003 [Server] Repository for the filter list (singleton): interface, in-memory, Cosmos DB implementation, factory and contract tests — `source/packages/server/src/repositories/{types,memory}.ts`, `source/packages/server/src/repositories/cosmos/{documents,factory}.ts`, `source/packages/server/test/repositories-memory.test.ts`, `source/packages/server/test/repositories-cosmos.test.ts`, `source/packages/server/test/contracts/` — covers AC-005
- [x] T004 [Server] Read functions: the filter list (public, cached under the portfolio tag, unreadable → error result) and the admin read with the number of photos per filter — `source/packages/server/src/content/read.ts`, `source/packages/server/src/content/admin-read.ts`, `source/packages/server/test/content-read.test.ts`, `source/packages/server/test/content-admin-read.test.ts` — covers AC-005, AC-006 (counts), AC-011 (read error)
- [x] T005 [Server] Change functions: add, rename, reorder, remove a filter; validated by `core`, written, and revalidating the portfolio pages, admin photo forms and home page; `filter_in_use` counts photos from the photo repository — `source/packages/server/src/content/portfolio-filter-changes.ts`, `source/packages/server/src/index.ts`, `source/packages/server/test/portfolio-filter-changes.test.ts` — covers AC-005, AC-007, AC-008, AC-009, AC-010, AC-011 (revalidation)
- [x] T006 [Server] Adding and saving a photo check its filters against the stored list at each save (`filters_unknown` and `required` otherwise, nothing stored) — `source/packages/server/src/content/portfolio-changes.ts`, `source/packages/server/src/content/change.ts`, `source/packages/server/test/portfolio-changes.test.ts`, `source/packages/server/test/content-portfolio.test.ts` — covers AC-012 (refusal), AC-014
- [x] T007 [Server] Seed: the four launch filters (English and Spanish names, launch keys) created only when no list exists, before the launch photos; photos keep Dogs — `source/packages/server/src/seed/launch.ts`, `source/packages/server/src/seed/seed.ts`, `source/packages/server/test/seed.test.ts`, `source/packages/server/test/seed-launch.test.ts` — covers AC-004
- [x] T008 [Web] Admin API wrappers over the change functions (add, rename, reorder, remove), behind the admin guard — `source/apps/web/app/api/admin/portfolio/filters/route.ts` and `…/filters/order/route.ts`, `source/apps/web/test/api-admin-guarded.test.ts`, `source/apps/web/test/api-portfolio-filters.test.ts` — covers AC-007, AC-008, AC-009, AC-010 (route level)
- [x] T009 [Web] Admin page `/admin/portfolio/filters` (list with both names and usage counts, unavailable state), the "Manage filters" button on `/admin/portfolio`, and the admin list showing filter names from the list; admin messages — `source/apps/web/app/admin/(frame)/portfolio/filters/page.tsx`, `source/apps/web/components/admin/portfolio/{filters-list,portfolio-list}.tsx` and CSS Modules, `source/apps/web/messages/admin.en.json`, `source/apps/web/test/admin-portfolio-filters.test.tsx`, `source/apps/web/test/admin-portfolio-list.test.tsx` — covers AC-006, AC-011, AC-013
- [x] T010 [Web] Add form and rename panel: field errors beside fields as F-11 AC-009, focus on the first wrong field, typed text kept, "Saving…", failure message, the 12-filter message — `source/apps/web/components/admin/portfolio/{filter-add-form,filter-rename}.tsx` and CSS Modules, `source/apps/web/messages/admin.en.json`, `source/apps/web/test/admin-portfolio-filters-forms.test.tsx` — covers AC-007, AC-008
- [x] T011 [Web] Move up / Move down (focus kept, buttons inactive while saving, failed save restores the list) and Remove with its confirmation and refusals (in use, last filter) — `source/apps/web/components/admin/portfolio/filters-list.tsx` and CSS Modules, `source/apps/web/messages/admin.en.json`, `source/apps/web/test/admin-portfolio-filters-order.test.tsx`, `source/apps/web/test/admin-portfolio-filters-remove.test.tsx` — covers AC-009, AC-010
- [x] T012 [Web] Photo add and edit forms: one checkbox per filter of the list, labelled with the English name; "Choose at least one filter." also for an unknown key; the fixed `PORTFOLIO_FILTERS` and the four `filters.*` admin labels are gone — `source/apps/web/components/admin/portfolio/photo-form.tsx`, `source/apps/web/app/admin/(frame)/portfolio/{new,[id]}/page.tsx`, `source/apps/web/messages/admin.en.json`, `source/apps/web/test/admin-portfolio-form.test.tsx` — covers AC-012, AC-014
- [x] T013 [Web] Public portfolio: the filter row is "All" plus the list from the database in the page's language; `?filter=` with a key of the list, All for anything else; the four names leave `en.json` and `es.json`; `PORTFOLIO_FILTERS` and `parseFilter` are removed from `core`; the public API shows keys only and nothing from the admin — `source/apps/web/app/[locale]/portfolio/page.tsx`, `source/apps/web/components/portfolio/portfolio.tsx`, `source/apps/web/messages/{en,es}.json`, `source/packages/core/src/{catalog-documents,portfolio}.ts`, `source/apps/web/test/portfolio-page.test.tsx`, `source/apps/web/test/portfolio-larger-view.test.tsx`, `source/apps/web/test/messages.test.ts` — covers AC-015, AC-016, AC-017, AC-018
- [ ] T014 [Docs] `architecture.md` (data model row, portfolio data flow, a decision in §6), `features.md` note, F-10 stories note that D4's fixed list is replaced, and the manual checklist for AC-019 — `spec/documents/architecture.md`, `spec/documents/features.md`, `spec/specifications/F-10-portfolio/stories.md`, `spec/specifications/F-31-portfolio-filters/checklist.md` — covers AC-019 (checklist)

## Rationale

- **One singleton document** holds the whole ordered list (at most 12 entries), so reorder is one write, the order is the array order, and the Cosmos DB repository is the existing singleton shape. Photos keep storing filter keys, so the stored photos and shared links need no migration.
- **Order follows the layers** of `architecture.md` §1 and decision 30: rules in `core` (T001, T002), repository (T003), read and change functions (T004–T006), seed (T007), route wrappers (T008), then screens (T009–T013), docs last. Rules in `core` come first because every later task calls them.
- **Green at every step:** T002 keeps the old `PORTFOLIO_FILTERS` and `parseFilter` so the photo form and the public page still compile; T012 and T013 stop using them, and T013 deletes them.
- **Seed before photos** (T007): the launch photos reference the Dogs key, which must exist in the list.
- **The photo save checks the list** (T006) at each save, so a filter removed in another tab is refused (AC-012) and a filter added a moment ago is accepted (AC-014).
- **Public API (AC-018):** the featured photos route keeps answering filters as keys, as in F-10 AC-033; it gains no counts or admin data, and the localised names reach pages through the filter list read.
- **UI tasks split** (T009–T011) so each stays under the size guard; messages for the admin come only from `admin.en.json`; styles are CSS Modules with tokens (`.claude/rules/ui-styling.md`).
- No new library. No prerequisite feature is open: F-10 is complete (its AC-037 waits for Azure, which this feature does not touch).

## Layer Tags

| Tag | Scope |
|-----|-------|
| `[Build]` | Project setup, manifests, scripts |
| `[Docs]` | Documentation changes required by the feature |
| `[Core]` | `source/packages/core`: the filter list rules, key generator, schemas |
| `[Server]` | `source/packages/server`: repository, read and change functions, seed |
| `[Web]` | `source/apps/web`: routes, admin and public pages, components, messages |
