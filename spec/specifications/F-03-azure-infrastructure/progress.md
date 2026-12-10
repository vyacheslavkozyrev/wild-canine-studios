# Progress — Azure infrastructure and deployment (F-03)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ✅ Complete | 2026-12-03 | `research.md`: region, rates, Functions plan, registry, Cosmos DB, logs, costs |
| Specify  | ✅ Complete | 2026-12-03 | Approved by the user: 48 criteria (35 auto, 13 device); decisions D1–D7 |
| UX       | ➖ Not needed | 2026-12-03 | Infrastructure only; no screens (the `www` redirect and health route have no UI) |
| Plan     | ✅ Complete | 2026-12-03 | Approved by the user; 14 tasks; `package-lock.json` left out of the size guard |
| Build    | ✅ Complete | 2026-12-03 | 14 of 14 tasks committed |
| Verify   | ✅ Complete | 2026-12-10 | 34 `[auto]` criteria pass (AC-045 removed) (417 tests in the `scripts` project, 5117 in the whole run); AC-001 to AC-003 checked against `architecture.md`; nine `[device]` criteria moved to F-32 (the real deployment is F-32); the budget criteria were dropped (owner-managed budgets) |

**Closed 2026-12-10:** the templates, workflows and runbook are complete and were exercised by a real deployment (a first deployment as `dev`, redone as `prod`, decision 37). The budget module and its criteria AC-045 and AC-046 were removed, resource names follow `wcs-<type>-<env>`, and the device criteria that need the production deployment moved to F-32. F-08 and F-09 are unblocked.

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | F-03 research recorded in architecture and CLAUDE.md setup | 2 suggestions fixed | 1186 passed (31 files) |
| T002 | Health route, www redirect, workspace file tracing | 1 warning, 2 suggestions fixed | 1199 passed (33 files) |
| T003 | Dockerfile and .dockerignore for the web image | 3 suggestions fixed, 1 deferred | 1209 passed (34 files) |
| T004 | Bicep base: parameters, Log Analytics, identities; offline compile helper | 1 blocker, 3 warnings, 3 suggestions fixed; 2 deferred | 1223 passed (35 files) |
| T005 | Key Vault (RBAC, purge protection) and Container Registry Basic (identity pull) | 2 warnings, 2 suggestions fixed; 1 deferred | 1233 passed (36 files) |
| T006 | Storage: private containers, no shared key, soft delete, data roles | 2 warnings, 1 suggestion fixed; 2 deferred | 1244 passed (37 files) |
| T007 | Cosmos DB free tier, throughput cap, periodic backup, data roles | 3 suggestions fixed | 1257 passed (38 files) |
| T008 | Email service, customer-managed domain, sender info, link switch | 1 warning fixed | 1269 passed (39 files) |
| T009 | Container Apps env and web app: sizing, revisions, KV secrets, domains, bootstrap | 1 blocker, 1 warning, 2 suggestions fixed | 1280 passed (40 files) |
| T010 | Functions Flex app for jobs: own host storage by identity, App Insights, KV refs | 2 warnings, 1 suggestion fixed; 2 deferred | 1287 passed (41 files) |
| T011 | Budget $50/month with 80/100% actual and 100% forecast alerts; jobs basic auth off | 1 blocker, 2 suggestions fixed | 1291 passed (42 files) |
| T012 | Deploy workflow: check, image by SHA, staging revision, jobs package | 2 blockers, 1 warning, 1 suggestion fixed; 1 deferred | 1304 passed (43 files) |
| T013 | Promote workflow: staging revision to 100%, old revisions deactivated | 2 warnings fixed; 2 deferred | 1313 passed (44 files) |
| T014 | Runbook infra/README.md; CLAUDE.md and README pointers | 5 warnings, 7 suggestions fixed; 1 deferred | 1317 passed (45 files) |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T003 `source/apps/web/Dockerfile:28` — a container runtime that injects its own `HOSTNAME` (the replica name) would make `server.js` bind to that host's address instead of `0.0.0.0`; traffic and probes to the replica IP still reach it, and overriding it needs an `ENTRYPOINT` or shell form that AC-005 rules out, so confirm during the AC-009 device check.
- T004 `source/scripts/test/infra/base.test.ts:28` — the 40-character base64 pattern would also flag a pinned 64-hex digest; kept strict on purpose, loosen only when a later task hits a real false positive. (T006 loosened it for resource type paths only: a run of letter-only words joined by `/` passes; a digest is still flagged.)
- T004 `source/scripts/test/infra/bicep.ts:74` — the SARIF lint parse has no automated positive case (a planted warning was checked by hand); a fixture would need a second lint run and more lines than the size guard allows.
- T006 `source/scripts/test/infra/base.test.ts:33` — a base64 value made only of letters and `/`, with no digit, `+` or padding, now passes the scan as a type path; a real key or token of 40+ characters almost never lacks all three, and tightening further would flag nested type paths again.
- T006 `infra/main.bicep:10` — `prefix` checks only its length in Bicep (no character rule), so the storage account name is valid only for a lowercase alphanumeric prefix; the parameter file shape test (AC-011) enforces that for production, and Bicep has no pattern decorator.
- T010 `infra/modules/jobs.bicep:131` — for later features, not this task: code using `DefaultAzureCredential` with a user-assigned identity needs `AZURE_CLIENT_ID` (the identity's client id) in the settings of both `web` and `jobs`; and the runbook must create the Key Vault secret `email-connection` before the first `jobs` deployment, or the `EMAIL_CONNECTION` reference stays unresolved.
- T010 `infra/modules/jobs.bicep:113` — SCM and FTP basic publishing credentials (`basicPublishingCredentialsPolicies`) are left at the default; turn them off with T012 once the deploy method (OIDC) is fixed, as the size guard leaves no room here. (Resolved in T011: both policies set to `allow: false`.)
- T008 `infra/main.bicep:19` — `linkEmailDomain` defaults to off, so any deployment after the link that omits it sets `linkedDomains` to empty and unlinks the domain (email stops); the parameter descriptions now say so, and the runbook and deploy workflow (T012, T014) must keep it on once verified.
- T005 `infra/modules/keyvault.bicep:18` — the vault name comes from `uniqueString(resourceGroup().id)` and purge protection is on, so recreating a deleted resource group under the same name meets the soft-deleted vault for 90 days and must recover it; the spec asks for purge protection, so the redeploy runbook (T014) should cover recovery.
- T013 `infra/scripts/promote.sh:20` — running promote twice with no deploy in between sends the same traffic list again, still holding the deactivated old revision at 0% (Azure CLI `traffic set` keeps the other entries at weight 0, it does not drop them); a deploy resets the list through Bicep. Whether the API accepts an inactive revision at 0% in that patch is unverified offline, so check it in the AC-044 device run.
- T013 `.github/workflows/promote.yml:9` — sharing the `deploy-production` group means GitHub keeps only one pending run: a promote waiting behind a running deploy is cancelled if another push arrives (or the reverse). AC-039 asks for one deployment at a time, so the group stays shared; rerun the cancelled one by hand.
- T012 `.github/workflows/deploy.yml:104` — the `jobs` package now carries its production `node_modules`, but `@wcs/core` and `@wcs/server` export TypeScript source, which Node.js will not run from `node_modules`; the first feature whose function imports them must build or bundle them.
- T014 `infra/README.md` (GitHub setup, step 2) — the GitHub identity gets **Role Based Access Control Administrator** without a condition, so a workflow on `main` could grant any role in the group (Owner included); a condition limiting it to the role definitions the templates assign (AcrPull, Key Vault Secrets User and the storage and metrics roles) would close that, but it puts role GUIDs in the runbook, which its no-id check rejects, and Contributor already lets that identity reconfigure the apps; revisit with a small script that reads the role ids from the templates.

---

## Test Results

_Criteria coverage matrix and manual checklist outcome._

Verify run 2026-12-03 on `main` (383308c): `source/scripts/task-check.sh` → `PASS — tests: 45 files, 1317 passed` (no failures, no skipped tests). All 35 `[auto]` criteria have passing tests; the 13 `[device]` criteria are in `checklist.md`. Every F-03 scope item in `features.md` is covered (Requirement Coverage S1–S12).

| Criterion | Tag | Covering tests (`F-03 AC-###`) | Status |
| --- | --- | --- | --- |
| AC-001 | device | `checklist.md` Part A | Pass (2026-12-10) |
| AC-002 | device | `checklist.md` Part A | Pass (2026-12-10) |
| AC-003 | device | `checklist.md` Part A | Pass (2026-12-10) |
| AC-004 | auto | `scripts/test/infra/dockerfile.test.ts` (3) | Pass |
| AC-005 | auto | `scripts/test/infra/dockerfile.test.ts` (1) | Pass |
| AC-006 | auto | `scripts/test/infra/dockerfile.test.ts` (2) | Pass |
| AC-007 | auto | `apps/web/test/next-config.test.ts` (1) | Pass |
| AC-008 | auto | `apps/web/test/health.test.ts` (3) | Pass |
| AC-009 | device | F-32 `checklist.md` (AC-002) | Moved to F-32 |
| AC-010 | auto | `scripts/test/infra/base.test.ts` (4) | Pass |
| AC-011 | auto | `scripts/test/infra/base.test.ts` (5) | Pass |
| AC-012 | auto | `scripts/test/infra/base.test.ts` (1) | Pass |
| AC-013 | auto | `scripts/test/infra/base.test.ts`, `web.test.ts` (2) | Pass |
| AC-014 | auto | `scripts/test/infra/web.test.ts` (3) | Pass |
| AC-015 | auto | `scripts/test/infra/web.test.ts` (1) | Pass |
| AC-016 | auto | `scripts/test/infra/keyvault.test.ts`, `web.test.ts` (7) | Pass |
| AC-017 | auto | `scripts/test/infra/web.test.ts` (4) | Pass |
| AC-018 | auto | `apps/web/test/next-config.test.ts` (3) | Pass |
| AC-019 | device | F-32 `checklist.md` (AC-009) | Moved to F-32 |
| AC-020 | auto | `scripts/test/infra/jobs.test.ts` (6) | Pass |
| AC-021 | auto | `scripts/test/infra/jobs.test.ts` (3) | Pass |
| AC-022 | device | F-32 `checklist.md` (AC-003) | Moved to F-32 |
| AC-023 | auto | `scripts/test/infra/storage.test.ts` (2) | Pass |
| AC-024 | auto | `scripts/test/infra/storage.test.ts` (2) | Pass |
| AC-025 | auto | `scripts/test/infra/storage.test.ts` (1) | Pass |
| AC-026 | auto | `scripts/test/infra/storage.test.ts` (2) | Pass |
| AC-027 | device | F-32 `checklist.md` (AC-004) | Moved to F-32 |
| AC-028 | auto | `scripts/test/infra/cosmos.test.ts` (5) | Pass |
| AC-029 | auto | `scripts/test/infra/cosmos.test.ts` (2) | Pass |
| AC-030 | auto | `scripts/test/infra/cosmos.test.ts` (2) | Pass |
| AC-031 | device | F-32 `checklist.md` (AC-005) | Moved to F-32 |
| AC-032 | auto | `scripts/test/infra/email.test.ts` (8) | Pass |
| AC-033 | auto | `scripts/test/infra/keyvault.test.ts` (5) | Pass |
| AC-034 | auto | `scripts/test/infra/web.test.ts` ("F-03 AC-016 AC-034 every secret is a Key Vault reference…"); secret names in the runbook also by `runbook.test.ts` (AC-047) | Pass |
| AC-035 | device | F-32 `checklist.md` (AC-012) | Moved to F-32 |
| AC-036 | auto | `scripts/test/infra/deploy-workflow.test.ts` (3) | Pass |
| AC-037 | auto | `scripts/test/infra/deploy-workflow.test.ts` (2) | Pass |
| AC-038 | auto | `scripts/test/infra/deploy-workflow.test.ts` (4) | Pass |
| AC-039 | auto | `scripts/test/infra/deploy-workflow.test.ts`, `promote.test.ts` (4) | Pass |
| AC-040 | auto | `scripts/test/infra/deploy-workflow.test.ts`, `promote.test.ts` (2) | Pass |
| AC-041 | device | F-32 `checklist.md` (AC-006) | Moved to F-32 |
| AC-042 | auto | `scripts/test/infra/promote.test.ts` (4) | Pass |
| AC-043 | auto | `scripts/test/infra/promote.test.ts` (2) | Pass |
| AC-044 | device | F-32 `checklist.md` (AC-010) | Moved to F-32 |
| AC-045 | auto | removed 2026-12-10 (owner-managed budgets) | Removed |
| AC-046 | device | removed 2026-12-10 (owner-managed budgets) | Removed |
| AC-047 | auto | `scripts/test/infra/runbook.test.ts` (4) | Pass |
| AC-048 | device | F-32 `checklist.md` (AC-001) | Moved to F-32 |

Test paths are relative to `source/`. Manual checklist: written, not yet run (AWAITING CONFIRMATION).

---

## Amendments

### Amendment — 2026-12-03
**Changed**: `stories.md` AC-004 and AC-020 (Node.js 24 LTS instead of 22), AC-016 and AC-034 (Azure Container Registry Basic pulled by managed identity; no registry credential secret). Approved by the user with the plan.
**Reason**: Research found Node.js 22 support on Azure Functions ends 2027-04-30 (Node.js 24 until 2029-04-30), and GitHub Container Registry would need a long-lived personal token stored and rotated by hand; Container Registry Basic (about $5 a month) needs none.
**Impact**: none; made before Build. T001 records both in `architecture.md`.

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```
