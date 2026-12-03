# Research — Azure infrastructure and deployment (F-03)

Checked 2026-12-03 by Claude during Plan. Prices are US dollars, pay-as-you-go retail prices for **North Central US**, taken from the public Azure Retail Prices API (`https://prices.azure.com/api/retail/prices`) unless a source says otherwise. Region and runtime availability were read with the Azure CLI (`az provider show -n Microsoft.App`, `az functionapp list-flexconsumption-locations`, `az functionapp list-flexconsumption-runtimes`).

## Region

**North Central US** (Illinois, the region nearest to Buffalo Grove). It offers Container Apps and the Functions Flex Consumption plan (both confirmed with the CLI), Cosmos DB, Storage, Key Vault, Container Registry and Log Analytics. Communication Services is a global resource with its data location set to `United States`. Whether the Cosmos DB free tier has capacity in the region is only known when the account is created; the runbook names Central US as the fallback.

## Container Apps (`web`)

| Meter (Consumption plan) | Price |
|---|---|
| vCPU, active | $0.000024 per vCPU-second |
| vCPU, idle | $0.000003 per vCPU-second |
| Memory, active and idle | $0.000003 per GiB-second |
| Requests | $0.40 per million |
| Free grant per subscription per month | 180,000 vCPU-seconds, 360,000 GiB-seconds, 2 million requests |

A replica is **active** while it uses more than 0.01 vCPU or receives more than 1,000 bytes per second, and **idle** otherwise. Health probe requests are not billed. A consumption-only environment has no environment fee; the $0.10 per hour "Environment Management" meter applies to dedicated workload profiles and private endpoints, which are not used.

One replica of 0.25 vCPU and 0.5 GiB for a 30-day month (2,592,000 s): 648,000 vCPU-s and 1,296,000 GiB-s. After the free grant, fully idle: 468,000 × $0.000003 + 936,000 × $0.000003 ≈ **$4.21**; with 10% of the time active, add about $1.36 ≈ **$5.60**. A staging revision runs a second replica until it is promoted and the old revision deactivated, which costs about $0.14 per day.

Sources: [Container Apps pricing](https://azure.microsoft.com/en-us/pricing/details/container-apps/), [Container Apps billing](https://learn.microsoft.com/en-us/azure/container-apps/billing).

## Functions (`jobs`)

**Flex Consumption** plan, which Microsoft recommends for new serverless apps in place of the older Linux Consumption plan. Free grant per subscription per month: **100,000 GB-s** of on-demand execution time and **250,000 executions**; then $0.000026 per GB-s and $0.000004 per 10 executions (no free grant for always-ready instances, which are not used). Expected cost at our load: **$0**.

Node.js runtimes on Flex Consumption in North Central US: 20 (end of support 2026-04-30), **22 (end of support 2027-04-30)**, **24 (default, end of support 2029-04-30)**, 26 (preview-era, end 2029-04-30). Node.js 22 reaches its end of support five months after this research; **Node.js 24 LTS is proposed** for the `jobs` runtime and the `web` image (the workspace minimum stays `>=22`).

Sources: [Flex Consumption plan](https://learn.microsoft.com/azure/azure-functions/flex-consumption-plan), [Functions pricing](https://azure.microsoft.com/en-us/pricing/details/functions/), [Flex Consumption how-to](https://learn.microsoft.com/azure/azure-functions/flex-consumption-how-to).

## Container registry

| Option | Cost | Pull from Container Apps |
|---|---|---|
| GitHub Container Registry (private) | Free plan: 500 MB storage and 1 GB transfer a month for Packages; GitHub says container registry storage and bandwidth are currently free, with a month's notice before that changes | Needs a personal access token with `read:packages` stored as a secret: long-lived, tied to a person, rotated by hand |
| **Azure Container Registry Basic** | $0.1666 per day (about **$5.07** a month), 10 GiB included, then $0.10 per GB-month | **Managed identity** (`AcrPull`), no stored secret; the workflow pushes with its OIDC identity (`AcrPush`) |

**Proposed: Azure Container Registry Basic**, the fallback already named in `architecture.md` §5: no token to store or rotate, the same region as the app, and well inside the budget. Old images are kept to the last 10 by the deploy workflow.

Sources: [GitHub Packages billing](https://docs.github.com/en/billing/concepts/product-billing/github-packages), [Container Registry tiers](https://learn.microsoft.com/azure/container-registry/container-registry-skus), [Container Registry pricing](https://azure.microsoft.com/pricing/details/container-registry/).

## Database — Cosmos DB for NoSQL, free tier

- Free for the life of the account: the first **1000 RU/s** and **25 GB** of storage; **one free-tier account per subscription**, chosen when the account is created.
- No charge when the account has one database with shared throughput of at most 1000 RU/s; the account's total throughput limit is set to 1000 so it can never be raised past the free amount by mistake.
- **Periodic backup:** two backup copies are free; each extra copy is billed as backup storage. Proposed: an interval of 24 hours and a retention of 48 hours (exactly two copies), geo-redundant backup storage (the default).
- Keys (local authentication) are turned off; `web` and `jobs` use their managed identities with the built-in data contributor role.

Sources: [Cosmos DB free tier](https://learn.microsoft.com/azure/cosmos-db/free-tier), [Optimize dev and test cost](https://learn.microsoft.com/azure/cosmos-db/optimize-dev-test), [Periodic backup](https://learn.microsoft.com/azure/cosmos-db/periodic-backup-restore-introduction), [Modify the backup interval and retention](https://learn.microsoft.com/en-us/azure/cosmos-db/periodic-backup-modify-interval-retention).

## Storage

- Cool tier (LRS) data stored: **$0.0152 per GB-month**; early deletion before 30 days is charged as if stored 30 days (galleries stay open 60 days, so originals are never deleted that early in normal use).
- Soft-deleted blobs are billed as stored data for the retention period. Proposed retention: **7 days** for blobs and containers.
- Shared key access can be turned off: Functions on Flex Consumption reaches its host storage and deployment container with a managed identity, and `web` issues user-delegation SAS with its identity.

Source: [Blob Storage pricing](https://azure.microsoft.com/pricing/details/storage/blobs/), [Soft delete for blobs](https://learn.microsoft.com/azure/storage/blobs/soft-delete-blob-overview).

## Log Analytics

- Analytics Logs: the first **5 GB a month per billing account** are free, then $2.76 per GB; **31 days** of retention are included, then $0.12 per GB-month.
- Proposed: one workspace, retention 30 days, a daily ingestion cap of **0.15 GB** (about 4.6 GB a month, inside the free 5 GB).

Source: [Azure Monitor pricing](https://azure.microsoft.com/pricing/details/monitor/).

## Monthly estimate at the assumed load

8 sessions a month, 300 originals of 15 MB each (about 36 GB of new originals a month, about 430 GB after a year).

| Item | Estimate |
|---|---|
| Container Apps, one replica, mostly idle | $4–6 |
| Container Registry Basic | $5 |
| Functions (Flex Consumption, inside the free grant) | $0 |
| Blob Storage: originals in cool (about $6.50 at 430 GB) plus previews, zips and soft-deleted data | $7–12 at the steady state |
| Outbound traffic (first 100 GB a month free) | $0–2 |
| Cosmos DB (free tier) | $0 |
| Log Analytics (inside the free 5 GB) | $0 |
| Communication Services Email, Key Vault | under $1 |
| **Total** | **about $16–26**, under the $50 budget |

## Custom domain and email (procedure facts for the runbook)

- A Container Apps managed certificate for the **apex** domain needs an `A` record to the environment's static IP and a `TXT` record `asuid` with the domain verification ID; **`www`** needs a `CNAME` to the app's default host name and a `TXT` record `asuid.www`. The host name is added first without a binding, then the managed certificate is issued, then the binding is turned on ([custom domains with free certificates](https://learn.microsoft.com/azure/container-apps/custom-domains-managed-certificates)).
- An Email Communication Services **customer-managed domain** is verified with a `TXT` record, then SPF (`TXT`) and DKIM (two `CNAME` records); it can be linked to the Communication Services resource only once verified ([add a custom domain](https://learn.microsoft.com/azure/communication-services/quickstarts/email/add-custom-verified-domains)).
- Both need DNS records that exist only after the first deployment, so the templates take two switches (`bindCustomDomains`, `linkEmailDomain`), off for the first deployment and turned on after the records are verified.
