# Progress — Azure infrastructure and deployment (F-03)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ✅ Complete | 2026-12-03 | `research.md`: region, rates, Functions plan, registry, Cosmos DB, logs, costs |
| Specify  | ✅ Complete | 2026-12-03 | Approved by the user: 48 criteria (35 auto, 13 device); decisions D1–D7 |
| UX       | ➖ Not needed | 2026-12-03 | Infrastructure only; no screens (the `www` redirect and health route have no UI) |
| Plan     | ✅ Complete | 2026-12-03 | Approved by the user; 14 tasks; `package-lock.json` left out of the size guard |
| Build    | ✅ Complete | 2026-12-03 | 14 of 14 tasks committed |
| Verify   | ⏳ Pending  |      | Criteria coverage and the manual checklist |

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
