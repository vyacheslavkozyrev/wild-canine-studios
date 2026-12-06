# Progress — Admin sign-in and admin frame (F-08)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-06 | Approved by the user: 49 criteria (45 auto, 4 device; 50 with AC-050 added at UX); decisions D1–D8; dependency F-03 (Verify blocked on Azure) overridden by the user |
| UX       | ✅ Complete | 2026-12-06 | Approved by the user with Claude's recommendations: 21 screens; usability review (2 major + 4 minor fixed) and visual review (1 major + 9 minor fixed); stories amended (AC-037, AC-050 added) |
| Plan     | ✅ Complete | 2026-12-06 | Approved by the user; 24 tasks; `next-auth` v4 approved |
| Build    | 🔄 In Progress | 2026-12-06 | 10 of 24 tasks committed |
| Verify   | ⏳ Pending  |      | Criteria coverage and the manual checklist |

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

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T003 `source/packages/core/src/policy-versions.ts:125` (`versionNumbers`/`compareVersions`, F-07 code): numbers are compared as `Number`, so above 2^53 a `suggestNextVersion` result (computed with `BigInt`) can compare equal to its source and be refused as `version_not_greater`; outside T003's scope (F-07 rule) and not reachable with real version labels.
- T004 `source/packages/server/src/repositories/cosmos/policy-versions.ts:106` (`deleteDraft`): the point delete carries no `IfMatch` ETag, so a publish of the same version racing a discard (two admin tabs) could delete the just-published version; the publish batch has the same gap (F-07 code) and the plan asks for a plain point delete, so optimistic concurrency for both belongs in its own task.
- T006 `source/apps/web/app/api/auth/[...nextauth]/route.ts:29`: `NEXTAUTH_URL` is set from `AUTH_URL` only when the sign-in route runs; T007's guard (`getServerSession` outside this route) must set it the same way from `adminAuthConfig`, so the guard does not depend on the auth route having run first; belongs to T007's scope.
- T007 (resolves the T006 entry above): `source/apps/web/auth/guard.ts` `configure` sets `NEXTAUTH_URL` before every session read.
- T007 `source/apps/web/auth/guard.ts:44` (`configure`) and `source/apps/web/app/api/auth/[...nextauth]/route.ts:18`: the not-configured log line and the `NEXTAUTH_URL` write are duplicated; the route could call one shared helper, but the route file is outside T007's file list, so the change belongs to a task that touches it.
- T009 `source/apps/web/test/admin-messages.test.tsx:51` (`missingKeys`): only literal keys (`t("…")`) are read, so a key built at run time (``t(`Sections.${id}`)``, as T011's section list will do) is not checked; T011's frame test should check every section key of `web/admin/sections.ts` against `admin.en.json`.
- T009 `source/apps/web/test/admin-messages.test.tsx:250` (AC-012 no-store): proven through the layout's `dynamic = "force-dynamic"` only, not the response header; a page under `app/admin/` exists from T010, so the header belongs to that task's tests or Verify.

---

## Test Results

_Criteria coverage matrix and manual checklist outcome._

---

## Amendments

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```
