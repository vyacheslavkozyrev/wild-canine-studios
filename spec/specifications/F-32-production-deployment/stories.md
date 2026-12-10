# User Stories — Production deployment (F-32)

Feature entry: `spec/documents/features.md` → F-32
Requirements owned by this feature: the F-32 scope items listed in **Requirement Coverage**. It takes over the `[device]` criteria of F-03 that need the real deployment (F-03 AC-009, AC-019, AC-022, AC-027, AC-031, AC-035, AC-041, AC-044, AC-048) and the criteria other features deferred until Azure existed (F-07 AC-030, F-08 AC-048, F-10 AC-037).

Decisions from Specify (owner, 2026-12-10; Claude's proposals marked):

- **D1 — The one environment is `prod`.** The subscription allows one Cosmos DB free-tier account (`architecture.md` decision 20), so there is one environment (decision 25) and it is production. Every resource is named `wcs-<type>-<env>` with `env = prod` (decision 37); the resource group is `wcs-rg-prod`.
- **D2 — The first deployment, done as `dev`, was redone as `prod`.** Azure cannot rename a resource group or most of its resources, so `wcs-rg-dev` was deleted (it held only seeded launch content and placeholder secrets) and the base deployment was repeated into `wcs-rg-prod` (2026-12-10). The first push to `main` after that creates the `web` app.
- **D3 — (proposed by Claude) The pipeline stays as F-03 D3 built it:** a push to `main` runs the checks, builds the image and deploys a `staging` revision at 0% of the traffic; the Promote workflow, started by hand, moves the traffic. Open question for the owner: should the promotion become automatic later (for example after a green deploy)? It is not part of this feature unless the owner says so.
- **D4 — The studio's domain and email domain are part of this feature** (F-03 D5): `wildcaninestudios.com` with `www` redirecting to it, and the email domain verified and linked.
- **D5 — Costs are watched by the owner.** The templates hold no budget; the owner keeps the budgets at subscription scope (decision 37).

## Out of Scope

- A second environment, other regions, autoscaling beyond one replica, a CDN, a web application firewall (F-03 Out of Scope).
- Real values for the Stripe secrets and `email-connection`: the features that use them enter them (F-16, F-09). They hold placeholders until then.
- Cost budgets and their alerts (D5).
- Changing the application's behaviour; this feature changes the runbook only where a deployment step was wrong or missing.

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-32 AC-003`).

### US-001: Production resources from the repository

**As the** owner
**I want** the production resources created by following the runbook from an empty resource group
**So that** the deployment is repeatable and I know it works

**Requirements:** S1, D1, D2

#### Acceptance Criteria

- [ ] AC-001 `[device]`: following `infra/README.md` from an empty resource group, the owner creates the federated identity, the repository variables, the DNS records (apex, `www`, the email domain) and the secret values, and the first deployment succeeds; `CLAUDE.md` Layout and `README.md` point to it. (Moved from F-03 AC-048.)
- [ ] AC-002 `[device]`: the image built by the workflow starts, answers `/api/health` with 200 and shows the site's page. (F-03 AC-009.)
- [ ] AC-003 `[device]`: the `jobs` app deployed by the workflow starts without errors in the portal (no functions yet). (F-03 AC-022.)
- [ ] AC-004 `[device]`: an anonymous request to a blob URL in each container is refused. (F-03 AC-027.)
- [ ] AC-005 `[device]`: the portal shows the Cosmos DB free tier applied and the backup policy, and the cost analysis shows no throughput charge. (F-03 AC-031.)

---

### US-002: A push deploys, a person promotes

**As the** owner
**I want** each push to `main` to appear on a staging address and the live site to change only when I promote it
**So that** I see a change working before the clients do

**Requirements:** S2, D3

#### Acceptance Criteria

- [ ] AC-006 `[device]`: a push to `main` runs the workflow to the end, and the new revision answers at its `staging` label URL while the live site still serves the previous revision. (F-03 AC-041.)
- [ ] AC-010 `[device]`: running the promote workflow moves `https://wildcaninestudios.com` to the staging revision. (F-03 AC-044.)

---

### US-003: The launch content is on the live site

**As the** owner
**I want** the launch content and photos in the production database and image store
**So that** the live site shows the studio, not an error page

**Requirements:** S3

#### Acceptance Criteria

- [ ] AC-007 `[device]`: the seed run (runbook step 8) creates the launch documents and the six photos, and the home, services, portfolio, contact and one policy page of the live site show them in both languages. (F-07 AC-030.)
- [ ] AC-008 `[device]`: the `portfolio` container holds the web size and the thumbnail of each photo and no original; the image route answers with an immutable cache header; no page shows a storage address. (F-10 AC-037.)

---

### US-004: The studio's domain with HTTPS

**As a** client
**I want** to open `wildcaninestudios.com` and get a secure site
**So that** I can trust it with my booking

**Requirements:** S4, D4

#### Acceptance Criteria

- [ ] AC-009 `[device]`: `https://wildcaninestudios.com` serves the site with a valid certificate, `http://` is redirected to `https://`, and `https://www.wildcaninestudios.com` redirects to the apex domain. (F-03 AC-019.)
- [ ] AC-011 `[device]`: the studio's Google account signs in at `https://wildcaninestudios.com/admin` and another account is refused. (F-08 AC-048.)

---

### US-005: Email from the studio's domain

**As the** owner
**I want** the email domain verified and linked
**So that** the site can send from the studio's address

**Requirements:** S5, D4

#### Acceptance Criteria

- [ ] AC-012 `[device]`: the email domain shows verified (domain, SPF and DKIM records) in the portal, and stays linked after a later deployment. (F-03 AC-035.)

---

## Requirement Coverage

| Requirement | Covered by |
|---|---|
| S1 Production resources created from the runbook | AC-001, AC-002, AC-003, AC-004, AC-005 |
| S2 Push to staging, promote by hand | AC-006, AC-010 |
| S3 Launch content on the live site | AC-007, AC-008 |
| S4 Studio domain with HTTPS and sign-in | AC-009, AC-011 |
| S5 Email domain verified and linked | AC-012 |
| D1 One environment, `prod` | AC-001 |
| D2 The first deployment redone as `prod` | AC-001 |
| D3 Staging by label, promoted by hand | AC-006, AC-010 |
| D4 Domain and email domain in this feature | AC-009, AC-011, AC-012 |
| D5 Budgets kept by the owner | none (out of the templates) |
