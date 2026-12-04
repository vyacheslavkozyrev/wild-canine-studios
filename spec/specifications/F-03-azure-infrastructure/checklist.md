# Manual Checklist — Azure infrastructure and deployment (F-03)

Covers the 13 `[device]` criteria in `stories.md`. Do the parts in order: the documents first (Part A), then the first deployment by `infra/README.md` (Parts B to F). Each check says which runbook step it follows. In the commands, `<rg>` is the resource group, and `out <name>` stands for
`az deployment group show -g <rg> -n main --query properties.outputs.<name>.value -o tsv`.

Mark each **Result** line `PASS` or `FAIL` and add a note for any failure.

Checks that also settle an open deferred finding from `progress.md` are marked **Deferred finding:**.

---

## Part A — Documents (before any deployment)

### AC-001 — Cosmos DB recorded in `architecture.md` §4

1. Open `spec/documents/architecture.md`, section **4. External services**, row **Database**.
2. Check that the row names **Azure Cosmos DB for NoSQL with the free tier** as decided, with no "proposed" or "_verify_" marker.
3. Check that it gives the free amount (1000 RU/s and 25 GB), the limit of **one free-tier account per subscription**, and the included periodic backups (two free copies, 24-hour interval, 48-hour retention).
4. Check that each fact has a source link, and that the row says when the facts were checked (2026-12-03).

**Expected:** all four points are present.
**Result:** ____

### AC-002 — Rates and cost estimate in §5 and decision 9

1. In `architecture.md`, open §6 decision 9 and §5 **Cost estimate**.
2. Check decision 9 gives the Container Apps rates: active vCPU, idle vCPU, memory, requests, and the monthly free grant (180,000 vCPU-seconds, 360,000 GiB-seconds, 2 million requests).
3. In the cost estimate, check the rows for: Functions on **Flex Consumption** with its free grant; **Container Registry Basic** with its included 10 GiB (the fallback taken in place of GitHub Container Registry); **Log Analytics** with its free 5 GB a month.
4. Check the **Total** row is under $50 (about $16–26) and states the assumed load.
5. Check each rate has a source link and the date checked (2026-12-03).

**Expected:** all rates, grants and the total are present, each with a source and date.
**Result:** ____

### AC-003 — Decisions D1–D7 and the region in §6

1. In `architecture.md` §6, find decisions **20 to 26**.
2. Check they record F-03 D1 to D7 in order (Cosmos DB free tier; code with offline checks; staging by label; OIDC; apex with `www` redirect; one environment; logs within the free allowance).
3. Check decision **27** names the region **North Central US** with the reason (nearest to Buffalo Grove, services confirmed there) and the fallback Central US.

**Expected:** decisions 20–27 are present and match D1–D7 and the region.
**Result:** ____

---

## Part B — Base deployment (runbook: Prerequisites, First deployment steps 1–4)

0. **Before step 2 (deferred finding, budget start date):** `infra/main.bicepparam` has `budgetStartDate = '2026-12-01'`. If you deploy in a later month, Azure may refuse a new budget that starts in an earlier month. If step 2 fails on the budget, set `budgetStartDate` to the first day of the current month, commit it, and run step 2 again. After the budget exists, never change the date again (runbook, Costs).
1. Follow **First deployment** steps 1 to 4: create the group, deploy the base with no web image, give yourself **Key Vault Secrets Officer**, create the four secrets with placeholder values (and refresh `jobs` as the Secrets section says).

**Expected:** the step 2 deployment ends with `"provisioningState": "Succeeded"`; the four secrets `stripe-secret-key`, `stripe-webhook-secret`, `email-connection`, `auth-secret` show in the vault.
**Result:** ____

### AC-046 — Budget in Cost Management

1. Portal → **Cost Management** → **Budgets**, scope: the resource group `<rg>`.
2. Open the budget named by `out budgetName`.
3. Check: amount **$50**, reset period **Monthly**, start date equals `budgetStartDate`.
4. Open **Alert conditions**: **Actual 80%**, **Actual 100%**, **Forecasted 100%**.
5. Check the alert recipient is **info@wildcaninestudios.com** (the studio inbox).

**Expected:** the budget and all three alerts exist, sent to the studio inbox.
**Deferred finding:** confirms the budget start date is accepted (T011).
**Result:** ____

### AC-031 — Cosmos DB free tier and backups

1. Portal → the Cosmos DB account in `<rg>` → **Overview**: check **Free tier discount: Opted in**.
2. **Settings → Cost management** (or **Features**): the total throughput limit is **1000 RU/s**.
3. **Data Explorer**: the database `out cosmosDatabaseName` has **shared 1000 RU/s (manual)**.
4. **Settings → Backup & Restore**: **Periodic**, interval **24 hours** (1440 minutes), retention **48 hours**, backup storage redundancy **Geo**.
5. Two or three days after the deployment: **Cost Management → Cost analysis**, scope `<rg>`, group by **Meter**. Check there is no Cosmos DB throughput (RU/s) charge above $0.

**Expected:** free tier applied, limit 1000, backup policy as above, no throughput cost.
**Result:** ____

### AC-027 — Anonymous blob access is refused

1. Read the blob endpoint: `out storageBlobEndpoint` (for example `https://<account>.blob.core.windows.net/`).
2. For each container `originals`, `previews`, `deliveries`, `portfolio`, `agreements`, run without signing in:
   `curl -s -o /dev/null -w '%{http_code}\n' "<endpoint><container>/check.txt"`
   and the container listing:
   `curl -s "<endpoint><container>?restype=container&comp=list" | head -c 300`
3. Optional, for a real blob: give yourself **Storage Blob Data Contributor** on the account, upload a small text file with `az storage blob upload --auth-mode login --account-name <account> -c originals -n check.txt -f <file>`, repeat step 2 for it, then delete the blob and remove your role.

**Expected:** every request is refused (HTTP 409 `PublicAccessNotPermitted`, or 403/404), never 200, and no listing or file content is returned.
**Result:** ____

---

## Part C — First push to `main` (runbook: GitHub setup, First deployment step 5)

1. Follow **GitHub setup** 1 to 3 (identity `wcs-github`, federated credential for `main`, the two roles, the four repository variables).
2. Push to `main` (or re-run the latest Deploy run).

**Expected:** the Deploy run is green: `check`, `build`, `deploy`. The `deploy` log says `No live web revision yet: the new image serves the live site directly`.
**Result:** ____

### AC-009 — The image starts and answers

1. Read `out webFqdn`.
2. Open `https://<webFqdn>/api/health`.
3. Open `https://<webFqdn>/`.
4. Portal → the container app → **Revisions and replicas**: the revision is **Running**, the replica healthy; **Log stream** shows Next.js "Ready" with no restart loop.
5. In **Containers → Environment variables** (or the log line), check the server listens on `0.0.0.0:3000`.

**Expected:** `/api/health` answers 200 with a short static body (no versions, no settings); the home page shows "Wild Canine Studios — Our new website is coming soon."; the probes pass and the replica does not restart.
**Deferred finding:** confirms the `HOSTNAME` concern (T003): the server binds to `0.0.0.0`, not to the replica's host name, and the probes reach it. (`web.bicep` also sets `HOSTNAME=0.0.0.0`.)
**Result:** ____

### AC-022 — The `jobs` app starts

1. Portal → the Functions app `out jobsAppName` → **Overview**: status **Running**.
2. **Functions** tab: empty list, no error banner.
3. **Diagnose and solve problems → Function App Down or Reporting Errors**, or **Log stream**: no host start error (for example "Worker was unable to load entry point" or a missing module).
4. **Environment variables**: `EMAIL_CONNECTION` shows a green **Key Vault Reference** status.
5. In the Deploy run, the jobs zip step (`config-zip`) ended without error.

**Expected:** the host starts cleanly with no functions and the Key Vault reference resolves.
**Deferred finding:** confirms the `jobs` package starts with its copied `node_modules` (T012). The later finding that `@wcs/core` and `@wcs/server` ship TypeScript only matters once a function imports them; it is not settled here. Also confirms the `email-connection` secret existed before `jobs` read it (T010).
**Result:** ____

---

## Part D — Domains and email (runbook: First deployment steps 6–7, DNS records)

1. Add the apex and `www` records from **DNS records** (A, `asuid` TXT, `www` CNAME, `asuid.www` TXT; a CAA record for DigiCert if the domain has CAA).
2. Set `customDomains = 'added'`, commit, push, wait for Deploy. Then `'bound'`, commit, push, wait.

**Expected:** both Deploy runs are green; the container app → **Custom domains** lists both host names with **Secured** status.
**Result:** ____

### AC-019 — HTTPS on the domain, `www` redirect

1. Open `https://wildcaninestudios.com` in a browser: the placeholder page shows, the padlock shows a valid certificate for `wildcaninestudios.com`.
2. `curl -sI http://wildcaninestudios.com/` → a redirect (301/308) to `https://wildcaninestudios.com/`.
3. `curl -sI "https://www.wildcaninestudios.com/a/b?x=1"` → a permanent redirect (308 or 301) with `location: https://wildcaninestudios.com/a/b?x=1`; the `www` certificate is valid (no `-k` needed).
4. `curl -sI https://wildcaninestudios.com/` → 200, no redirect.

**Expected:** all four as described.
**Result:** ____

### AC-035 — Email domain verified

1. Add the email records (verification TXT, SPF merged into one SPF record, two DKIM CNAMEs).
2. Portal → Email Communication Service `out emailServiceName` → **Provision domains** → `wildcaninestudios.com`. Verify each record.
3. When all show **Verified**, set `linkEmailDomain = true`, commit, push, wait for Deploy.
4. Portal → Communication Services `out communicationServiceName` → **Email → Domains**: the domain is **connected**.

**Expected:** Domain, SPF, DKIM and DKIM2 show **Verified**; the domain is linked after the deploy.
**Deferred finding:** after this, every later Deploy must keep `linkEmailDomain = true` (T008). On the next push (Part E), check the domain is still connected.
**Result:** ____

---

## Part E — Staging and promote (runbook: Deploy and promote)

### AC-041 — A push creates a staging revision

1. Make a small visible change (or an empty commit), push to `main`.
2. Wait for the Deploy run; it must be green.
3. At the end of the `deploy` job log, copy the URL `https://<app>---staging.<environment domain>`.
4. Open it: it answers (`/api/health` gives 200).
5. Open `https://wildcaninestudios.com`: it still serves the previous revision.
6. Portal → container app → **Revisions and replicas**: the new revision has **0%** traffic and label **staging**; the old revision has **100%**.

**Expected:** as described; the email domain is still linked (Part D).
**Result:** ____

### AC-044 — Promote moves the site

1. Actions → **Promote** → **Run workflow** on `main`.
2. The run is green; its log ends with `Promoted <revision>` and `Deactivated <old revision>`.
3. Open `https://wildcaninestudios.com`: it serves the new revision (the change from step 1 of AC-041 shows).
4. Portal → **Revisions and replicas**: the promoted revision has **100%**; the old revision is **Inactive**; one replica runs.
5. **Run Promote a second time** with no deploy in between.

**Expected:** steps 2–4 as described. On the second run: the workflow succeeds (or stops with a clear message) and changes nothing visible; the site keeps serving the promoted revision.
**Deferred finding:** step 5 confirms whether Azure accepts the traffic list that still holds the deactivated revision at 0% (T013). If the second run fails, record the error message.
**Result:** ____

---

## Part F — Runbook confirmed

### AC-048 — The runbook works from an empty resource group

1. Confirm Parts B to E were done by following `infra/README.md` only, from an empty resource group: the federated identity, the repository variables, the DNS records (apex, `www`, email domain), the secret values, and the first deployment all succeeded.
2. Note any step that was missing, unclear or in the wrong order.
3. Check `CLAUDE.md` **Layout** (`infra/` line) and `README.md` link to `infra/README.md`.

**Expected:** no step needed outside knowledge; both pointers exist.
**Result:** ____
