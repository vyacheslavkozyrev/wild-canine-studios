# Manual Checklist — Production deployment (F-32)

Covers the `[device]` criteria in `stories.md`. Follow `infra/README.md` from an empty resource group (`wcs-rg-prod`). Do the parts in order. Each check says which runbook step it follows. In the commands, `<rg>` is the resource group, and `out <name>` stands for
`az deployment group show -g <rg> -n main --query properties.outputs.<name>.value -o tsv`.

Mark each **Result** line `PASS` or `FAIL` and add a note for any failure.

Checks that also settle an open deferred finding from F-03's `progress.md` are marked **Deferred finding:**. These checks were moved here from F-03 on 2026-12-10 (F-03 AC-048, AC-009, AC-022, AC-027, AC-031, AC-041, AC-019, AC-044, AC-035; the budget checks were dropped).

---

## Part B — Base deployment (runbook: Prerequisites, First deployment steps 1–4)

1. Follow **First deployment** steps 1 to 4: create the group, deploy the base with no web image, give yourself **Key Vault Secrets Officer**, create the five secrets with placeholder values (and refresh `jobs` as the Secrets section says).

**Expected:** the step 2 deployment ends with `"provisioningState": "Succeeded"`; the five secrets `stripe-secret-key`, `stripe-webhook-secret`, `email-connection`, `auth-secret`, `auth-google-secret` show in the vault.
**Result:** ____

### AC-005 — Cosmos DB free tier and backups

1. Portal → the Cosmos DB account in `<rg>` → **Overview**: check **Free tier discount: Opted in**.
2. **Settings → Cost management** (or **Features**): the total throughput limit is **1000 RU/s**.
3. **Data Explorer**: the database `out cosmosDatabaseName` has **shared 1000 RU/s (manual)**.
4. **Settings → Backup & Restore**: **Periodic**, interval **24 hours** (1440 minutes), retention **48 hours**, backup storage redundancy **Geo**.
5. Two or three days after the deployment: **Cost Management → Cost analysis**, scope `<rg>`, group by **Meter**. Check there is no Cosmos DB throughput (RU/s) charge above $0.

**Expected:** free tier applied, limit 1000, backup policy as above, no throughput cost.
**Result:** ____

### AC-004 — Anonymous blob access is refused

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

1. Follow **GitHub setup** 1 to 3 (identity `wcs-id-github-prod`, federated credential for `main`, the two roles, the four repository variables).
2. Push to `main` (or re-run the latest Deploy run).

**Expected:** the Deploy run is green: `check`, `build`, `deploy`. The `deploy` log says `No live web revision yet: the new image serves the live site directly`.
**Result:** ____

### AC-002 — The image starts and answers

1. Read `out webFqdn`.
2. Open `https://<webFqdn>/api/health`.
3. Open `https://<webFqdn>/`.
4. Portal → the container app → **Revisions and replicas**: the revision is **Running**, the replica healthy; **Log stream** shows Next.js "Ready" with no restart loop.
5. In **Containers → Environment variables** (or the log line), check the server listens on `0.0.0.0:3000`.

**Expected:** `/api/health` answers 200 with a short static body (no versions, no settings); the home page shows "Wild Canine Studios — Our new website is coming soon."; the probes pass and the replica does not restart.
**Deferred finding:** confirms the `HOSTNAME` concern (T003): the server binds to `0.0.0.0`, not to the replica's host name, and the probes reach it. (`web.bicep` also sets `HOSTNAME=0.0.0.0`.)
**Result:** ____

### AC-003 — The `jobs` app starts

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

### AC-009 — HTTPS on the domain, `www` redirect

1. Open `https://wildcaninestudios.com` in a browser: the placeholder page shows, the padlock shows a valid certificate for `wildcaninestudios.com`.
2. `curl -sI http://wildcaninestudios.com/` → a redirect (301/308) to `https://wildcaninestudios.com/`.
3. `curl -sI "https://www.wildcaninestudios.com/a/b?x=1"` → a permanent redirect (308 or 301) with `location: https://wildcaninestudios.com/a/b?x=1`; the `www` certificate is valid (no `-k` needed).
4. `curl -sI https://wildcaninestudios.com/` → 200, no redirect.

**Expected:** all four as described.
**Result:** ____

### AC-012 — Email domain verified

1. Add the email records (verification TXT, SPF merged into one SPF record, two DKIM CNAMEs).
2. Portal → Email Communication Service `out emailServiceName` → **Provision domains** → `wildcaninestudios.com`. Verify each record.
3. When all show **Verified**, set `linkEmailDomain = true`, commit, push, wait for Deploy.
4. Portal → Communication Services `out communicationServiceName` → **Email → Domains**: the domain is **connected**.

**Expected:** Domain, SPF, DKIM and DKIM2 show **Verified**; the domain is linked after the deploy.
**Deferred finding:** after this, every later Deploy must keep `linkEmailDomain = true` (T008). On the next push (Part E), check the domain is still connected.
**Result:** ____

### F-09 AC-032 — A real email through the verified domain (moved here from F-09, 2026-12-10)

Follows AC-012 and needs `EMAIL_CONNECTION` in the Key Vault secret `email-connection` and the `web` app running on the domain. The email texts must be seeded in the production database (`emailTemplate`, 15 documents).

1. Open `/admin` on the live site, sign in, go to **Content → Emails** and open `booking-received`.
2. Click **Send a test to the studio inbox**. Observe "Test sent to the studio inbox." (one English and one Spanish email).
3. In the studio inbox: both arrived, not in spam, with `[Test] ` before the subject, from "Wild Canine Studios <info@wildcaninestudios.com>". In Gmail → **Show original**: SPF and DKIM show PASS.
4. Read the Spanish copy: it reads correctly, in "usted". Reply to it: the reply reaches the studio inbox.
5. Open `new-booking-request` and send its test: it arrives in the studio inbox.

**Expected:** all five as described.
**Result:** ____

---

## Part E — Staging and promote (runbook: Deploy and promote)

### AC-006 — A push creates a staging revision

1. Make a small visible change (or an empty commit), push to `main`.
2. Wait for the Deploy run; it must be green.
3. At the end of the `deploy` job log, copy the URL `https://<app>---staging.<environment domain>`.
4. Open it: it answers (`/api/health` gives 200).
5. Open `https://wildcaninestudios.com`: it still serves the previous revision.
6. Portal → container app → **Revisions and replicas**: the new revision has **0%** traffic and label **staging**; the old revision has **100%**.

**Expected:** as described; the email domain is still linked (Part D).
**Result:** ____

### AC-010 — Promote moves the site

1. Actions → **Promote** → **Run workflow** on `main`.
2. The run is green; its log ends with `Promoted <revision>` and `Deactivated <old revision>`.
3. Open `https://wildcaninestudios.com`: it serves the new revision (the change from step 1 of AC-006 shows).
4. Portal → **Revisions and replicas**: the promoted revision has **100%**; the old revision is **Inactive**; one replica runs.
5. **Run Promote a second time** with no deploy in between.

**Expected:** steps 2–4 as described. On the second run: the workflow succeeds (or stops with a clear message) and changes nothing visible; the site keeps serving the promoted revision.
**Deferred finding:** step 5 confirms whether Azure accepts the traffic list that still holds the deactivated revision at 0% (T013). If the second run fails, record the error message.
**Result:** ____

---

## Part G — Content and sign-in (runbook: First deployment step 8, Admin sign-in)

### AC-007 — The launch content is on the live site

1. Follow **First deployment** step 8 (seed with `COSMOS_AUTH=azure-cli`, `PORTFOLIO_BLOB_ENDPOINT` set, your two temporary roles), then remove your roles. If the `web` app was already running, restart its revision once.
2. The seed prints the counts per document type, with nothing `kept` on a first run.
3. Open the home, services, portfolio, contact and one policy page of the live site, in English and Spanish.

**Expected:** every page answers 200 and shows its text from the database, the three services and the six launch photos; no error page.
**Deferred finding:** settles F-07 AC-030.
**Result:** ____

### AC-008 — The portfolio store holds no original

1. Portal or `az storage blob list --auth-mode login --account-name <account> -c portfolio`: two files per photo (`<id>/<version>/web.jpg` and `thumb.jpg`), no other file.
2. `curl -sI` an image route address from the portfolio page: status 200, `content-type: image/jpeg`, an immutable `cache-control`.
3. View the source of the home and portfolio pages: no address of the storage account appears.

**Expected:** as described.
**Deferred finding:** settles F-10 AC-037.
**Result:** ____

### AC-011 — Google sign-in on the live domain

1. Follow **Admin sign-in** in the runbook (Google client with both redirect URIs, `auth-google-secret` in the vault, `authGoogleId` in `main.bicepparam`, the `ADMIN_EMAIL` repository secret).
2. Open `https://wildcaninestudios.com/admin` and sign in with the studio's Google account; then try another account.

**Expected:** the studio's account reaches the dashboard; the other account is refused.
**Deferred finding:** settles F-08 AC-048.
**Result:** ____

---

## Part H — Session photos (moved here from F-17, 2026-12-14)

These two checks of F-17 need the deployed site on the custom domain (the blob CORS rule allows `https://<domain>` and `https://www.<domain>` only). The steps and expected results are in `spec/specifications/F-17-session-upload-and-previews/checklist.md`, sections AC-017 and AC-029; run them there and record the result here too. Setup: the F-17 infrastructure deployed ("Session photos (F-17)" in `infra/README.md`), the photographer signed in at `/admin` on the custom domain, and a confirmed booking.

### F-17 AC-017 — A big upload to Azure

1. About 50 originals, one over 100 MB, dropped at once: progress, a responsive page, `PUT` requests going to the storage account.
2. A network drop of about 20 seconds in a batch of about 10: Retry on each failed file, nothing doubled.
3. Remove a ready photo and a failed upload.

**Expected:** every file reaches Ready or is retried to Ready; no size error.
**Result:** ____

### F-17 AC-029 — The watermark on real photos

1. A light, a dark and a portrait photo uploaded and Ready.
2. **Deferred finding (F-17 T007):** the studio name's lettering on a preview made on the Azure jobs host is drawn, not empty or boxes. If the host has no fonts, convert the text to paths or install a font.
3. The photographer judges the size and strength of the watermark.

**Expected:** the mark and the name are readable on all three, a corner crop does not remove the mark, and the photographer accepts it.
**Result:** ____

---

## Part F — Runbook confirmed

### AC-001 — The runbook works from an empty resource group

1. Confirm Parts B to E were done by following `infra/README.md` only, from an empty resource group: the federated identity, the repository variables, the DNS records (apex, `www`, email domain), the secret values, and the first deployment all succeeded.
2. Note any step that was missing, unclear or in the wrong order.
3. Check `CLAUDE.md` **Layout** (`infra/` line) and `README.md` link to `infra/README.md`.

**Expected:** no step needed outside knowledge; both pointers exist.
**Result:** ____
