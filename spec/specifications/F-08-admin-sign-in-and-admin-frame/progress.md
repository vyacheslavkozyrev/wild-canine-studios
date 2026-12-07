# Progress — Admin sign-in and admin frame (F-08)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-06 | Approved by the user: 49 criteria (45 auto, 4 device; 50 with AC-050 added at UX); decisions D1–D8; dependency F-03 (Verify blocked on Azure) overridden by the user |
| UX       | ✅ Complete | 2026-12-06 | Approved by the user with Claude's recommendations: 21 screens; usability review (2 major + 4 minor fixed) and visual review (1 major + 9 minor fixed); stories amended (AC-037, AC-050 added) |
| Plan     | ✅ Complete | 2026-12-06 | Approved by the user; 24 tasks; `next-auth` v4 approved |
| Build    | ✅ Complete | 2026-12-06 | 26 of 26 tasks committed |
| Verify   | ✅ Complete | 2026-12-06 | 46 of 46 auto criteria pass (118 files, 3788 tests); manual AC-007, AC-022 (after T026) and AC-039 confirmed by the user; AC-048 deferred by the user until the first Azure deployment |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | Record the F-08 sign-in and admin decisions | 0 blockers, 0 warnings, 2 suggestions fixed | 3112 passed (96 files) |
| T002 | Admin allow-list rule in core | 0 blockers, 0 warnings, 3 suggestions fixed | 3129 passed (97 files) |
| T003 | Policy rules: legal review at publish, discard a draft, next version | 0 blockers, 0 warnings, 2 suggestions fixed, 1 deferred | 3169 passed (97 files) |
| T004 | Policy repository: delete a draft, publish with the chosen legal review | 0 blockers, 0 warnings, 1 suggestion deferred | 3197 passed (97 files) |
| T005 | Admin read functions; publish with legal review; discard a draft (614 lines, accepted by the user) | 0 blockers, 0 warnings, 1 suggestion fixed | 3223 passed (98 files) |
| T006 | next-auth v4 and the admin sign-in configuration (464 lines, accepted by the user) | 0 blockers, 2 warnings and 1 suggestion fixed, 1 deferred to T007 | 3253 passed (99 files) |
| T007 | Admin guard for pages and routes (620 lines, within the amended size guard) | 0 blockers, 3 warnings and 2 suggestions fixed, 1 deferred | 3305 passed (100 files) |
| T008 | Admin area outside the language routing; robots and sitemap | 0 blockers, 1 warning and 1 suggestion fixed | 3319 passed (100 files) |
| T009 | Admin root layout, admin message file and the admin rewrite exception | 0 blockers, 1 warning fixed, 2 suggestions deferred | 3351 passed (101 files) |
| T010 | Sign-in page and the not-set-up page | 0 blockers, 1 warning and 1 suggestion fixed | 3390 passed (102 files) |
| T011 | Admin frame: top bar, side navigation and the section list | 0 blockers, 1 suggestion fixed, 1 deferred; 1 warning moved to T013 (Amendment) | 3441 passed (103 files) |
| T012 | Admin phone menu | 0 blockers, 2 warnings and 1 suggestion fixed | 3455 passed (104 files) |
| T013 | Dashboard, sections not built yet, and the frame's return-to path | 0 blockers, 1 warning and 3 suggestions fixed | 3499 passed (106 files) |
| T014 | Admin routes for studio settings and page texts | 0 blockers, 0 warnings, 2 suggestions fixed, 1 deferred | 3524 passed (108 files) |
| T015 | Admin routes for policy versions | 0 blockers, 1 warning and 3 suggestions fixed | 3556 passed (109 files) |
| T016 | Shared admin form pieces and the save hook | 0 blockers, 0 warnings, 1 suggestion fixed, 1 deferred | 3586 passed (110 files) |
| T017 | Leave without saving prompt and the browser's leave prompt | 0 blockers, 0 warnings, 1 suggestion fixed | 3605 passed (111 files) |
| T018 | Content index and studio settings form | 0 blockers, 0 warnings, 3 suggestions fixed, 2 deferred | 3632 passed (113 files) |
| T019 | Page texts list and the Markdown editor with preview | 0 blockers, 0 warnings, 1 suggestion fixed, 1 deferred | 3658 passed (114 files) |
| T020 | Policies list, versions page and new draft | 0 blockers, 2 warnings and 3 suggestions fixed | 3697 passed (115 files) |
| T021 | Policy draft editor and read-only versions | 0 blockers, 0 warnings, 1 suggestion deferred | 3721 passed (116 files) |
| T022 | Discard and publish confirmations | 0 blockers, 1 warning and 3 suggestions fixed, 1 deferred | 3744 passed (117 files) |
| T025 | Content card notes | 0 blockers, 2 warnings and 1 suggestion fixed, 2 deferred | 3747 passed (117 files) |
| T023 | Sign-in settings and secrets in Azure | 1 blocker and 1 warning fixed, 4 notes deferred | 3754 passed (117 files) |
| T024 | Local and runbook setup for the admin sign-in | 0 blockers, 1 warning and 2 suggestions fixed | 3785 passed (118 files) |
| T026 | Admin frame fits the window | 0 blockers, 0 warnings, 2 suggestions fixed | 3788 passed (118 files) |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T003 `source/packages/core/src/policy-versions.ts:125` (`versionNumbers`/`compareVersions`, F-07 code): numbers are compared as `Number`, so above 2^53 a `suggestNextVersion` result (computed with `BigInt`) can compare equal to its source and be refused as `version_not_greater`; outside T003's scope (F-07 rule) and not reachable with real version labels.
- T004 `source/packages/server/src/repositories/cosmos/policy-versions.ts:106` (`deleteDraft`): the point delete carries no `IfMatch` ETag, so a publish of the same version racing a discard (two admin tabs) could delete the just-published version; the publish batch has the same gap (F-07 code) and the plan asks for a plain point delete, so optimistic concurrency for both belongs in its own task.
- T006 `source/apps/web/app/api/auth/[...nextauth]/route.ts:29`: `NEXTAUTH_URL` is set from `AUTH_URL` only when the sign-in route runs; T007's guard (`getServerSession` outside this route) must set it the same way from `adminAuthConfig`, so the guard does not depend on the auth route having run first; belongs to T007's scope.
- T007 (resolves the T006 entry above): `source/apps/web/auth/guard.ts` `configure` sets `NEXTAUTH_URL` before every session read.
- T007 `source/apps/web/auth/guard.ts:44` (`configure`) and `source/apps/web/app/api/auth/[...nextauth]/route.ts:18`: the not-configured log line and the `NEXTAUTH_URL` write are duplicated; the route could call one shared helper, but the route file is outside T007's file list, so the change belongs to a task that touches it.
- T023 for T024: `.github/workflows/deploy.yml` now holds `ADMIN_EMAIL: ${{ secrets.ADMIN_EMAIL }}` (a reference, not a value); the AC-045 scan for the sign-in names followed by a non-empty value must accept `${{ secrets.… }}` references. The "Admin sign-in" step should send `ADMIN_EMAIL` for Azure to the repository secret (`infra/README.md`, GitHub setup step 4) and list both site redirect URIs (`https://<fqdn>/…` before `customDomains` is `bound`, `https://<domain>/…` after; noted in First deployment step 6).
- T023 `infra/modules/web.bicep` (`siteUrl`): `AUTH_URL` is the live address for every revision, so signing in on the `staging` label URL returns to the live site; a per-revision address would need `deploy-web.sh` to set it on the staging revision, outside T023's scope.
- T023 AC-048 says "the develop environment", but the infrastructure has one environment (`deploy-production`, one resource group); Verify should read it as the deployed site.
- T009 `source/apps/web/test/admin-messages.test.tsx:51` (`missingKeys`): only literal keys (`t("…")`) are read, so a key built at run time (``t(`Sections.${id}`)``, as T011's section list will do) is not checked; T011's frame test should check every section key of `web/admin/sections.ts` against `admin.en.json`.
- T009 `source/apps/web/test/admin-messages.test.tsx:250` (AC-012 no-store): proven through the layout's `dynamic = "force-dynamic"` only, not the response header; a page under `app/admin/` exists from T010, so the header belongs to that task's tests or Verify.
- T011 WARNING, unresolved `source/apps/web/app/admin/(frame)/layout.tsx:17`: the layout calls `requireAdminPage("/admin")` because a layout is not told the path; it renders in parallel with its page, so a visitor with no session may land on sign-in with `returnTo=/admin` instead of the page asked for (AC-004, AC-008). Fix chosen by the orchestrator: `proxy.ts` also matches `/admin` and, for those paths only, forwards the request with a header holding pathname + search (no language handling, no redirect); the layout reads it with `headers()` through `safeReturnTo`. Not applied: about 45 more lines take T011 past the 650-line guard (647 now), and T008's AC-013 tests assert the proxy matcher skips `/admin`, so they would have to be rewritten as behaviour tests. Proposal: amend T013 (the first pages under `(frame)`, and AC-008's guard test) to carry it.
- T011 `source/apps/web/admin/sections.ts:13` (`ADMIN_ROOT_PATH`) and `source/apps/web/auth/guard.ts:34` (`ADMIN_ROOT`): the same `/admin` constant twice; the guard could import it, but `guard.ts` is outside T011's file list and the task is at its size limit.
- T014 `source/apps/web/app/api/admin/content/pages/[id]/route.ts:16` (`isPageTextId`): the same guard as F-07's `source/apps/web/app/api/pages/[id]/route.ts:9`; `core` could export one, but that touches `core` and the F-07 route, outside T014's file list.
- T016 `source/apps/web/components/admin/form/message-band.tsx:16`: the band is a live region (`role="status"`) mounted together with its text, which some screen readers do not announce; a region kept mounted in the form with only its text changing would be, but that moves into each form (T018 onward) and T016 is at its size limit (no code lines may be added).
- T018 `source/apps/web/app/admin/(frame)/content/studio/page.tsx:26`: the breadcrumb separator `›` is written in the component (`aria-hidden`, decorative); moving it to a CSS `::before` with `content: "›" / ""` adds about four lines, and T018 is at its size limit (648 lines, fixes may add none).
- T018 `source/apps/web/test/admin-studio.test.tsx:190` (AC-029): the test proves the "Couldn't save" text but not that it sits above the save button; the order is fixed in `studio-form.tsx`, and an order assertion adds lines T018's size limit does not allow; Verify can check it.
- T019 `source/apps/web/components/admin/content/content.module.css:98,120` (`.table thead th`, `.tab`): the 14 px size has no token and is now written three times in this module (and once in `form.module.css`), where the styling rule asks for once; a `--text-14`-style token in `tokens.css` (or one shared selector) adds lines, and T019 is at its size limit (fixes may add none).
- T021 `source/apps/web/components/admin/content/policy-read-only.tsx:25` (the `renderMarkdown` catch): the "preview failed" band of a read-only version whose body the renderer refuses has no test; a test with such a body adds about 15 lines, and T021 is at its size limit (fixes may add no net lines); Verify can check it.
- T022 `source/apps/web/components/admin/form/unsaved-changes.tsx:126` (`LeaveDialog`): it duplicates `ConfirmDialog`'s scrim, focus and Escape handling; reusing `ConfirmDialog` means moving it from `content/` to `form/` and touching T017's file outside T022's plan line, so it is left for a later task.
- T025 `source/apps/web/app/admin/(frame)/content/page.tsx:15` (`day`): the third copy of the "Dec 5, 2026" studio-time-zone formatter (also `content/pages/page.tsx:12`, `components/admin/content/policy-versions.tsx:23`); one shared formatter means touching files outside T025's plan line, so it is left for a later task.
- T025 `source/apps/web/components/admin/content/content.module.css:87` (`.note`): one more 14 px literal in the module, the same gap as the T019 entry above; the shared token or selector belongs to that follow-up.

---

## Test Results

_Criteria coverage matrix and manual checklist outcome._

Verify run 2026-12-06, `main` at `7bce6e5`: `source/scripts/task-check.sh` exit 0, `PASS — tests: 118 files, 3785 passed` (0 failed, 0 skipped). Test counts below are the passing tests whose name carries `F-08` and the criterion. Paths are relative to `source/`.

| Criterion | Tag | Covering tests (all passed) |
| --------- | --- | --------------------------- |
| AC-001 | auto | 11 — `apps/web/test/admin-sign-in.test.tsx` |
| AC-002 | auto | 22 — `packages/core/test/admin.test.ts`, `apps/web/test/admin-auth-config.test.ts` |
| AC-003 | auto | 27 — `apps/web/test/admin-auth-config.test.ts`, `admin-sign-in.test.tsx` |
| AC-004 | auto | 50 — `apps/web/test/admin-guard.test.ts`, `admin-frame.test.tsx`, `admin-sign-in.test.tsx`, `routing.test.ts` |
| AC-005 | auto | 38 — `apps/web/test/admin-auth-config.test.ts`, `admin-guard.test.ts`, `admin-frame.test.tsx`, `admin-sign-in.test.tsx` |
| AC-006 | auto | 14 — `apps/web/test/admin-auth-config.test.ts`, `admin-guard.test.ts` |
| AC-007 | device | checklist |
| AC-008 | auto | 51 — `apps/web/test/admin-pages-guarded.test.ts`, `admin-guard.test.ts`, `admin-frame.test.tsx` |
| AC-009 | auto | 14 — `apps/web/test/admin-guard.test.ts`, `api-admin-guarded.test.ts` |
| AC-010 | auto | 8 — `apps/web/test/admin-guard.test.ts`, `admin-frame.test.tsx` |
| AC-011 | auto | 7 — `apps/web/test/admin-auth-config.test.ts`, `admin-guard.test.ts`, `scripts/test/infra/base.test.ts` |
| AC-012 | auto | 26 — `apps/web/test/admin-guard.test.ts`, `admin-messages.test.tsx`, `admin-sign-in.test.tsx`, `sitemap-robots.test.ts` |
| AC-013 | auto | 26 — `apps/web/test/routing.test.ts`, `next-config.test.ts` |
| AC-014 | auto | 5 — `apps/web/test/admin-auth-config.test.ts` |
| AC-015 | auto | 15 — `apps/web/test/admin-frame.test.tsx`, `admin-menu.test.tsx`, `admin-sign-in.test.tsx` |
| AC-016 | auto | 15 — `apps/web/test/admin-frame.test.tsx`, `admin-menu.test.tsx` |
| AC-017 | auto | 12 — `apps/web/test/admin-menu.test.tsx` |
| AC-018 | auto | 11 — `apps/web/test/admin-dashboard.test.tsx` |
| AC-019 | auto | 20 — `apps/web/test/admin-dashboard.test.tsx`, `admin-frame.test.tsx` |
| AC-020 | auto | 117 — `apps/web/test/admin-messages.test.tsx`, `admin-frame.test.tsx`, `admin-sign-in.test.tsx` |
| AC-021 | auto | 14 — `apps/web/test/admin-messages.test.tsx`, `brand.test.ts` |
| AC-022 | device | checklist (3 supporting tests in `apps/web/test/admin-menu.test.tsx`) |
| AC-023 | auto | 5 — `apps/web/test/admin-dashboard.test.tsx` |
| AC-024 | auto | 3 — `apps/web/test/admin-dashboard.test.tsx` |
| AC-025 | auto | 4 — `apps/web/test/admin-studio.test.tsx` |
| AC-026 | auto | 1 — `apps/web/test/admin-studio.test.tsx` |
| AC-027 | auto | 3 — `apps/web/test/admin-studio.test.tsx`, `admin-form.test.tsx`, `api-admin-content.test.ts` |
| AC-028 | auto | 18 — `apps/web/test/admin-form.test.tsx`, `admin-studio.test.tsx` |
| AC-029 | auto | 7 — `apps/web/test/admin-form.test.tsx`, `admin-studio.test.tsx`, `admin-page-texts.test.tsx` (band above the save button confirmed in `studio-form.tsx`, T018 deferred note) |
| AC-030 | auto | 4 — `apps/web/test/admin-page-texts.test.tsx` |
| AC-031 | auto | 3 — `apps/web/test/admin-page-texts.test.tsx` |
| AC-032 | auto | 8 — `apps/web/test/admin-page-texts.test.tsx`, `api-admin-content.test.ts` |
| AC-033 | auto | 6 — `apps/web/test/admin-policies.test.tsx` |
| AC-034 | auto | 30 — `packages/core/test/policy-versions.test.ts`, `apps/web/test/admin-policies.test.tsx`, `api-admin-policies.test.ts` |
| AC-035 | auto | 9 — `apps/web/test/admin-draft-editor.test.tsx` |
| AC-036 | auto | 52 — `packages/core/test/policy-versions.test.ts`, `packages/server/test/repositories-memory.test.ts`, `repositories-cosmos-policies.test.ts`, `content-change.test.ts`, `apps/web/test/admin-publish.test.tsx`, `api-admin-policies.test.ts` |
| AC-037 | auto | 24 — `packages/server/test/content-change.test.ts`, `apps/web/test/admin-publish.test.tsx`, `api-admin-policies.test.ts` |
| AC-050 | auto | 20 — `apps/web/test/admin-unsaved.test.tsx`, `admin-studio.test.tsx`, `admin-page-texts.test.tsx`, `admin-draft-editor.test.tsx` |
| AC-038 | auto | 15 — `apps/web/test/admin-policies.test.tsx`, `admin-publish.test.tsx`, `api-admin-policies.test.ts` |
| AC-039 | device | checklist |
| AC-040 | auto | 18 — `packages/server/test/content-admin-read.test.ts` |
| AC-041 | auto | 43 — `packages/core/test/policy-versions.test.ts`, `packages/server/test/content-change.test.ts`, `repositories-memory.test.ts`, `repositories-cosmos-policies.test.ts` |
| AC-042 | auto | 13 — `apps/web/test/api-admin-content.test.ts`, `api-admin-policies.test.ts` |
| AC-043 | auto | 30 — `apps/web/test/api-admin-content.test.ts`, `api-admin-policies.test.ts` |
| AC-044 | auto | 6 — `apps/web/test/admin-boundaries.test.ts` |
| AC-045 | auto | 23 — `scripts/test/env-example.test.ts` |
| AC-046 | auto | 8 — `scripts/test/infra/web.test.ts`, `base.test.ts`, `deploy-workflow.test.ts` |
| AC-047 | auto | 9 — `scripts/test/infra/runbook.test.ts` |
| AC-048 | device | checklist (blocked until the first Azure deployment) |
| AC-049 | auto | 10 — `scripts/test/documents.test.ts` |

Gaps: none. 46 of 46 `[auto]` criteria pass. Scope of `features.md` F-08 is covered (Requirement Coverage table in `stories.md`; every scope item maps to at least one criterion).

Manual checklist (`checklist.md`): AC-007, AC-022, AC-039 pending the user's local run; AC-048 blocked until the first Azure deployment.

---

## Amendments

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```

### Amendment — 2026-12-06
**Changed**: `plan.md` T013 (the size guard was amended in the plan's preamble at T007)
**Reason**: T011 review left a WARNING: the `(frame)` layout cannot know the asked-for path, so it guards with `returnTo=/admin` and a visitor with no session could return to the dashboard instead of the page asked for (AC-004, AC-008). The fix (proxy forwards the path in a request header for `/admin` paths; the layout reads it through `safeReturnTo`; T008's routing tests rewritten as behaviour tests) did not fit T011's size guard. No page exists under `(frame)` before T013, so the bug cannot occur earlier. The user chose to fold the fix into T013.
**Impact**: T013 gains `web/proxy.ts`, `web/app/admin/(frame)/layout.tsx` and `web/test/routing.test.ts` and covers AC-004 and AC-013 as well.

### Amendment — 2026-12-06 (T016)
**Changed**: `plan.md` T018, T020, T021, T022
**Reason**: T016 (shared admin form pieces) reached the size guard (641 lines, 399 code) after leaving out four pieces: the error summary of screen 09, the policy error messages, a one-line text input, and the phone footer of screen 20.
**Impact**: each piece moves to the task that first uses it: error summary and text input → T018; `invalid_version`, `version_not_greater`, `draft_exists`, `unknown_field` → T020; phone footer → T021; `not_a_draft`, `invalid_legal_review` → T022.

### Amendment — 2026-12-06 (T018)
**Changed**: `plan.md` T020
**Reason**: T018 reached the size guard (648 lines, 378 code) without screen 07's right-hand notes on the three Content cards.
**Impact**: T020, which reads the policy list, adds them.

### Amendment — 2026-12-06 (T020)
**Changed**: `plan.md` T020, T021, new T025
**Reason**: T020 reached the size guard (620 lines, 398 code) with the screen 07 card notes (carried from T018) unbuilt. Its dynamic folder is `[policyId]` (not `[id]`), and the version numbers in its table are not yet links because their pages come in T021.
**Impact**: new task T025 (Content card notes, about 45 lines) runs after T022, before the `infra` tasks; T021's path uses `[policyId]` and it adds the version links. Build now counts 25 tasks.

### Amendment — 2026-12-06 (Verify)
**Changed**: `plan.md` new T026
**Reason**: at the manual checklist the user reported that each admin section's content area takes more vertical space than the window, so the page scrolls vertically even when the content is short; it should take the available space only (AC-022).
**Impact**: T026 fixes the frame's height; Verify re-runs the AC-022 check afterwards.
