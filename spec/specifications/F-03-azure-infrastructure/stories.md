# User Stories — Azure infrastructure and deployment (F-03)

Feature entry: `spec/documents/features.md` → F-03
Requirements owned by this feature: the F-03 scope items S1–S12 and the Specify decisions D1–D7, listed in **Requirement Coverage**; `architecture.md` §4, §5 (Hosting, Infrastructure, Container images, cost estimate) and decision 9; idea decisions 10, 23, 24 and 36 (HTTPS, gallery backups).

Decisions from Specify (owner, 2026-12-03):

- **D1** The database is **Azure Cosmos DB for NoSQL with the free tier** (one free-tier account per subscription). Its total throughput is capped at the free amount, so it can never bill for throughput, and it keeps the periodic backups Cosmos DB includes at no charge.
- **D2** F-03 delivers **code with offline checks**: the Bicep templates, the Dockerfile and the GitHub Actions workflows, checked by automated tests in `task-check.sh`. The **first real deployment** (the Azure subscription, the GitHub repository, DNS records, secret values) is done by the owner from a written runbook and confirmed with the manual checklist.
- **D3** **Staging revision by label, promoted by hand.** Each push to `main` deploys a new revision of `web` with 0% of the traffic under the label `staging`; a manually started workflow moves 100% of the traffic to it.
- **D4** GitHub Actions signs in to Azure with **OIDC (a federated identity)**; no Azure secret is stored in GitHub.
- **D5** (proposed by Claude; the owner has not set up `www` yet) **`wildcaninestudios.com` serves the site**; `www.wildcaninestudios.com` has its own free managed certificate and redirects permanently to the same path on the apex domain.
- **D6** (proposed by Claude) **One environment** (production) with one region for every resource, chosen in research as the region nearest to Buffalo Grove where every service and the Cosmos DB free tier are available. Staging is a revision of the same app, not a second environment. *Amended 2026-12-10 (decision 37): the one environment is `prod`; every resource is named `wcs-<type>-<env>` with `env` a template parameter that allows `dev` and `prod`; the production deployment and its device checks are F-32.*
- **D7** (proposed by Claude) **Logs stay within the free allowance**: one Log Analytics workspace for `web` and `jobs` with a daily ingestion cap and the free retention period, so logging cannot exceed the budget.

## Out of Scope

- Tables, containers and documents inside the database, and the repositories that use them (`server`, from F-08 on); F-03 creates the account and the database only.
- Code that sends email, signs in the photographer, issues SAS URLs or handles Stripe (F-08, F-09, F-16 onwards); F-03 provides the resources and the secret slots they use.
- Background functions (previews, zips, retention, the release PDF) (F-15, F-17, F-20, F-21); F-03 deploys the empty `jobs` app.
- Secret values (Stripe keys, the webhook secret, sign-in secrets): the owner enters them in Key Vault; nothing in the repository holds a value.
- The DNS zone itself: the domain stays with its current registrar or DNS host; the owner adds the records the runbook lists.
- A separate staging environment, other regions, autoscaling beyond one replica, a CDN, a web application firewall.
- Pull-request previews and branch deployments; checks on pull requests.
- The Google Business Profile and local search setup (F-06).

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-03 AC-003`). Tests about infrastructure files read the files in `infra/`, the compiled Bicep templates, the `Dockerfile` and the workflow files; they never call Azure, GitHub or the network.

### US-001: Research recorded before resources are built

**As a** developer
**I want** the open Azure facts confirmed and written down
**So that** the templates are built on checked prices and limits, and the budget holds

**Requirements:** S1, D1, D6

#### Acceptance Criteria

- [ ] AC-001 `[device]`: `architecture.md` §4 names Cosmos DB for NoSQL with the free tier as the database (no longer "proposed"), with the confirmed free amount (throughput and storage), the limit of one free-tier account per subscription, and the included periodic backups, each with its source link and the date checked.
- [ ] AC-002 `[device]`: `architecture.md` §6 decision 9 and the §5 cost estimate give the confirmed Container Apps rates (active vCPU, memory, idle rate) and the monthly free grant, the Functions hosting plan chosen for `jobs` with its free grant, the container registry with its free limit (or the fallback taken), Log Analytics' free allowance, and a monthly total at the assumed load that stays under $50, each with its source link and the date checked.
- [ ] AC-003 `[device]`: `architecture.md` §6 records the F-03 decisions D1–D7 as numbered decisions, and the chosen region with the reason.

### US-002: The web app as a container image

**As a** developer
**I want** a Dockerfile that builds the Next.js standalone output of `@wcs/web`
**So that** Container Apps runs the same image that the checks built

**Requirements:** S2

#### Acceptance Criteria

- [ ] AC-004 `[auto]`: a multi-stage `Dockerfile` builds `@wcs/web` from the workspace with `npm ci` and the lock file, uses a Node.js 24 LTS base image pinned to a version tag, and copies only the standalone output, `.next/static` and `public` into the final stage.
- [ ] AC-005 `[auto]`: the final stage runs as a non-root user, listens on port 3000 on all interfaces, and starts the standalone `server.js` with `node`.
- [ ] AC-006 `[auto]`: no `ARG` or `ENV` in the Dockerfile carries a secret (no name containing `KEY`, `SECRET`, `TOKEN`, `PASSWORD` or `CONNECTION`), and a `.dockerignore` keeps `node_modules`, `.next`, `.git`, `.env*` and `local.settings.json` out of the build context.
- [ ] AC-007 `[auto]`: the Next.js configuration traces files from the workspace root, so the standalone output includes the workspace packages `@wcs/web` imports.
- [ ] AC-008 `[auto]`: `GET /api/health` answers 200 with a body that contains no configuration, version of a dependency, or secret, and reads no database or storage; it is what the container's probes call.
- AC-009 *(moved to F-32 AC-002, 2026-12-10)*: the image built by the workflow starts, answers `/api/health` with 200 and shows the placeholder page.

### US-003: Infrastructure as Bicep

**As a** developer
**I want** every Azure resource described in Bicep under `infra/`
**So that** the whole environment can be created and changed from the repository

**Requirements:** S3–S9, S12, D6, D7

#### Acceptance Criteria

- [ ] AC-010 `[auto]`: `infra/main.bicep` compiles without errors or warnings with the Bicep linter; every resource takes its location from one `location` parameter, and its names from one prefix parameter.
- [ ] AC-011 `[auto]`: no Bicep file or parameter file contains a secret value: secure parameters are marked `@secure()` and have no default, and the parameter files hold only names, the domain, the region, the alert email address and identifiers.
- [ ] AC-012 `[auto]`: the parameter file for production passes the compiled template's parameter check (every required parameter set, no unknown parameter).

### US-004: Web on Container Apps

**As a** developer
**I want** `web` running on Azure Container Apps at the sized defaults
**So that** the site is served for a few dollars a month without cold starts

**Requirements:** S3, S9, S11, D3, D5, D7

#### Acceptance Criteria

- [ ] AC-013 `[auto]`: a Container Apps environment (Consumption) sends its logs to a Log Analytics workspace that has a daily ingestion cap and a retention period within the free allowance confirmed in research.
- [ ] AC-014 `[auto]`: the `web` container app requests 0.25 vCPU and 0.5 GiB, with at least and at most one replica, ingress on port 3000 with HTTPS only (HTTP is not allowed), and liveness and readiness probes on `/api/health`.
- [ ] AC-015 `[auto]`: the `web` app is in multiple-revision mode and keeps few inactive revisions, so a staging revision can run beside the live one.
- [ ] AC-016 `[auto]`: the `web` app has a managed identity; it pulls its image from the Azure Container Registry with that identity (the registry's admin user is off, no registry password), and its application secrets are Key Vault references read through that identity, never values in the template.
- [ ] AC-017 `[auto]`: the custom domains `wildcaninestudios.com` and `www.wildcaninestudios.com` are bound to the `web` app with free managed certificates, the domain given as a parameter.
- [ ] AC-018 `[auto]`: a request to `www.wildcaninestudios.com/<path>?<query>` is answered with a permanent redirect to `https://wildcaninestudios.com/<path>?<query>`; a request to the apex domain is not redirected.
- AC-019 *(moved to F-32 AC-009, 2026-12-10)*: `https://wildcaninestudios.com` serves the site with a valid certificate, `http://` is redirected to `https://`, and `https://www.wildcaninestudios.com` redirects to the apex domain.

### US-005: Jobs on Azure Functions

**As a** developer
**I want** the `jobs` Functions app created and deployable
**So that** the later features only add functions, not infrastructure

**Requirements:** S4

#### Acceptance Criteria

- [ ] AC-020 `[auto]`: a Functions app for Node.js 24 on the plan chosen in research has a managed identity, HTTPS only, a minimum TLS version of 1.2, sends its logs to the same Log Analytics workspace, and reads its secrets as Key Vault references.
- [ ] AC-021 `[auto]`: the Functions host storage is reached with the managed identity, not an account key or connection string.
- AC-022 *(moved to F-32 AC-003, 2026-12-10)*: the `jobs` app deployed by the workflow starts without errors in the portal (no functions yet).

### US-006: Private storage with soft delete as the gallery backup

**As the** studio
**I want** photos and signed copies stored privately, with deleted files recoverable for a short time
**So that** originals are never public and an accidental deletion can be undone (idea decision 36)

**Requirements:** S5

#### Acceptance Criteria

- [ ] AC-023 `[auto]`: the storage account has the private containers `originals`, `previews`, `deliveries`, `portfolio` and `agreements`; public blob access is disabled for the account, and no container sets a public access level.
- [ ] AC-024 `[auto]`: the account allows HTTPS only with a minimum TLS version of 1.2, and shared key (account key) access is turned off, so access goes through managed identities and user-delegation SAS only.
- [ ] AC-025 `[auto]`: blob soft delete and container soft delete are on, with the retention in days given by a parameter whose default is the short period chosen in research.
- [ ] AC-026 `[auto]`: the `web` and `jobs` identities have the data roles they need on the storage account (read and write blobs, issue user-delegation SAS; `jobs` also queues), and no identity has an owner or account-key role.
- AC-027 *(moved to F-32 AC-004, 2026-12-10)*: an anonymous request to a blob URL in each container is refused.

### US-007: Database with backups

**As a** developer
**I want** a Cosmos DB account on the free tier with backups
**So that** records are stored at no cost and can be restored

**Requirements:** S1, S6, D1

#### Acceptance Criteria

- [ ] AC-028 `[auto]`: a Cosmos DB for NoSQL account has the free tier on, its total throughput limit set to the free amount, a database with shared throughput within that limit, and local authentication (keys) turned off.
- [ ] AC-029 `[auto]`: the account uses periodic backup with the interval, retention and redundancy that keep the backups free, as recorded in research.
- [ ] AC-030 `[auto]`: the `web` and `jobs` identities have the Cosmos DB built-in data contributor role on the account, and no other identity has data access.
- AC-031 *(moved to F-32 AC-005, 2026-12-10)*: the portal shows the free tier applied and the backup policy, and the cost analysis shows no throughput charge.

### US-008: Email, Key Vault and identities

**As a** developer
**I want** the email service, the secret store and the identities in place
**So that** later features send email and read secrets without keys in code

**Requirements:** S7, S8

#### Acceptance Criteria

- [ ] AC-032 `[auto]`: a Communication Services resource is linked to an Email Communication Service with the custom domain `wildcaninestudios.com` (customer managed) and the sender `info`.
- [ ] AC-033 `[auto]`: a Key Vault uses Azure role-based access (no access policies), has soft delete and purge protection on, and the `web` and `jobs` identities have only the role to read secrets.
- [ ] AC-034 `[auto]`: the apps reference the secrets the later features need by name (Stripe secret key, Stripe webhook secret, the email connection, the sign-in secret); the template creates no secret value, and the runbook lists each name for the owner to fill in.
- AC-035 *(moved to F-32 AC-012, 2026-12-10)*: the email domain shows verified (domain, SPF and DKIM records) in the portal.

### US-009: Build and deploy on push to `main`

**As a** developer
**I want** every push to `main` checked, built and deployed as a staging revision
**So that** what reaches Azure has passed the same checks as every task

**Requirements:** S10, S11, D3, D4

#### Acceptance Criteria

- [ ] AC-036 `[auto]`: the deploy workflow runs on push to `main` only, runs `source/scripts/task-check.sh` with the Node.js version from `source/.nvmrc` after `npm ci`, and later jobs run only when it passes.
- [ ] AC-037 `[auto]`: the workflow builds the image from the Dockerfile and pushes it to the registry tagged with the commit SHA (never only `latest`).
- [ ] AC-038 `[auto]`: the workflow signs in to Azure with OIDC (`id-token: write`, client, tenant and subscription IDs from repository variables, no client secret), deploys `infra/main.bicep`, deploys the `jobs` package, and creates a `web` revision with the new image that gets 0% of the traffic and the label `staging`.
- [ ] AC-039 `[auto]`: every workflow declares the least permissions it needs per job, runs one deployment at a time (a concurrency group without cancelling a running deploy), and pins every third-party action to a full commit SHA.
- [ ] AC-040 `[auto]`: no workflow file contains a secret value or prints one; secrets are read only from GitHub secrets or Azure.
- AC-041 *(moved to F-32 AC-006, 2026-12-10)*: a push to `main` runs the workflow to the end, and the new revision answers at its `staging` label URL while the live site still serves the previous revision.

### US-010: Promote the staging revision

**As the** owner
**I want** to move the site to the staging revision when I am happy with it
**So that** nothing reaches visitors without my check

**Requirements:** S11, D3

#### Acceptance Criteria

- [ ] AC-042 `[auto]`: a promote workflow started by hand (`workflow_dispatch`) signs in with OIDC, gives the revision labelled `staging` 100% of the traffic, and deactivates the revisions that no longer get traffic, so only one replica keeps running.
- [ ] AC-043 `[auto]`: the promote workflow stops with a clear message, changing nothing, when no revision is labelled `staging`.
- AC-044 *(moved to F-32 AC-010, 2026-12-10)*: running the promote workflow moves `https://wildcaninestudios.com` to the staging revision.

### US-011: Budget alert

**As the** owner
**I want** an email when spending approaches $50 a month
**So that** costs never pass the budget unnoticed (idea decision 24)

**Requirements:** S12

#### Acceptance Criteria

- AC-045 and AC-046 were removed on 2026-12-10: the owner keeps the cost budgets at subscription scope, so the templates hold none (`architecture.md` decision 37). Criterion numbers are not reused.

### US-012: Runbook and documentation

**As the** owner
**I want** written steps for the first deployment and for every later change
**So that** I can set up and run the infrastructure without guessing

**Requirements:** S9, S10, D2, D4, D5

#### Acceptance Criteria

- [ ] AC-047 `[auto]`: `infra/README.md` has the sections Prerequisites, First deployment, DNS records, Secrets, GitHub setup, Deploy and promote, and Costs; it names every secret of AC-034 and every repository variable the workflows read.
- AC-048 *(moved to F-32 AC-001, 2026-12-10)*: following `infra/README.md` from an empty resource group, the owner creates the federated identity, the repository variables, the DNS records (apex, `www`, the email domain) and the secret values, and the first deployment succeeds; `CLAUDE.md` Layout and `README.md` point to it.

---

## Requirement Coverage

| Requirement | Covered by |
|---|---|
| S1 Research: database chosen, Container Apps rates, idle billing, cost estimate (§4, §5, decision 9) | AC-001, AC-002, AC-003, AC-028, AC-029 |
| S2 Dockerfile for the Next.js standalone output | AC-004, AC-005, AC-006, AC-007, AC-008, AC-009 |
| S3 Container Apps environment and `web` app (one replica, 0.25 vCPU, 0.5 GiB, custom domain, free managed certificate) | AC-010, AC-013, AC-014, AC-015, AC-016, AC-017 |
| S4 Functions app for `jobs` | AC-020, AC-021, AC-022 |
| S5 Storage, private containers, soft delete for backups | AC-023, AC-024, AC-025, AC-026, AC-027 |
| S6 Database with backups | AC-028, AC-029, AC-030, AC-031 |
| S7 Communication Services Email | AC-032, AC-035 |
| S8 Key Vault and managed identities | AC-011, AC-016, AC-020, AC-033, AC-034 |
| S9 Custom domain with HTTPS | AC-017, AC-018, AC-019, AC-048 |
| S10 GitHub Actions: `task-check.sh`, build and push the image, deploy on push to `main` | AC-036, AC-037, AC-038, AC-039, AC-040, AC-041 |
| S11 Staging revision | AC-015, AC-038, AC-041, AC-042, AC-043, AC-044 |
| S12 Budget alert at $50 a month | removed 2026-12-10 (owner-managed budgets) |
| D1 Cosmos DB free tier | AC-001, AC-028, AC-029, AC-031 |
| D2 Code with offline checks, first deployment by the owner | AC-012, AC-047, AC-048 |
| D3 Staging by label, promoted by hand | AC-038, AC-042, AC-043, AC-044 |
| D4 OIDC sign-in | AC-038, AC-042, AC-047 |
| D5 Apex domain, `www` redirects | AC-017, AC-018, AC-019 |
| D6 One environment, one region | AC-003, AC-010 |
| D7 Logs within the free allowance | AC-013, AC-020 |
