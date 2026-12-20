# Infrastructure runbook (F-03)

Everything runs in one resource group, deployed from `infra/main.bicep` with the values in `infra/main.bicepparam`. The first deployment is done by hand, once. After that every push to `main` deploys, and a person promotes the new version to the live site. Background: `spec/documents/architecture.md` §5 and `spec/specifications/F-03-azure-infrastructure/`.

Every resource is named `wcs-<type>-<env>`, where `<env>` is `dev` or `prod` (the `env` parameter of `main.bicep`, set in the environment's parameter file); the one environment is `prod` and its resource group is `wcs-rg-prod`. Names that cannot hold hyphens (container registry, storage accounts) are `wcs<type><env><hash>`, for example `wcsacrprod<hash>`; the Key Vault, Cosmos DB and email names also end with a hash of the group, so they stay unique. `infra/main.bicepparam` holds the `prod` values; `dev` is allowed by the template for a later second environment.

In the commands below, `<rg>` is the resource group name (`wcs-rg-prod`), `<vault>` the Key Vault name and `<owner>/<repo>` the GitHub repository.

## Prerequisites

- An Azure subscription where the **Cosmos DB free tier is not used yet**. Each subscription gets one free-tier account, and the template asks for it.
- The Azure CLI, signed in with `az login` on the right subscription (`az account set --subscription <subscription>`), with Bicep installed (`az bicep install`).
- For the person doing the first deployment: **Owner** of the subscription. It creates the resource group, lets the first deployment register the resource providers of an empty subscription (Container Apps, Cosmos DB, Communication Services and the others), creates the role assignments of the templates, and recovers a deleted vault.
- A GitHub repository with this code, and permission to change its settings.
- Access to the DNS of the domain (`wildcaninestudios.com`).
- Region: **North Central US** (`northcentralus`, `location` in `main.bicepparam`). If the Cosmos DB free tier has no capacity there, use **Central US** (`centralus`). See step 2 below.

## First deployment

The templates need things done in this order. A resource that is missing a step stays switched off until a later deployment turns it on.

1. **Create the resource group.**
   `az group create -n <rg> -l northcentralus`
2. **Deploy the base, with no web image.**
   `az deployment group create -g <rg> -n main -f infra/main.bicep -p infra/main.bicepparam`
   With `webImage` empty, the template skips the `web` container app and its certificates. It creates everything else: the logs workspace, the identities, Key Vault, the registry, storage, Cosmos DB, email, the Container Apps environment and the `jobs` Functions app. Budgets are not part of the templates: the owner keeps them at subscription scope.
   If Cosmos DB fails because the free tier has no capacity, delete the group and start again from step 1 with a **new** group name in Central US (`az group create -n <new rg> -l centralus`), and set `param location = 'centralus'` in `main.bicepparam` (commit that change).
3. **Let yourself write secrets.** The vault uses role-based access, so even an Owner cannot write secrets until they have this role:
   ```
   vault=$(az deployment group show -g <rg> -n main --query properties.outputs.vaultName.value -o tsv)
   az role assignment create --role "Key Vault Secrets Officer" \
     --assignee "$(az ad signed-in-user show --query id -o tsv)" \
     --scope "$(az keyvault show -n "$vault" --query id -o tsv)"
   ```
   A new role can take a few minutes to apply.
4. **Create every secret** listed under [Secrets](#secrets). Until the feature that uses a secret is built, give it a placeholder value. The `web` app cannot be created while one of its Key Vault references points to a missing secret. Then make `jobs` read `EMAIL_CONNECTION` again (see [Secrets](#secrets)).
5. **Set up GitHub** (see [GitHub setup](#github-setup)), then **push to `main`**. If there is nothing new to push, re-run the latest Deploy run instead (Actions → Deploy → Re-run all jobs). The Deploy workflow builds the image, pushes it to the registry, and creates the `web` app with that image. On this first run the new image serves the site directly; there is no staging revision yet.
6. **Custom domains.** Add the DNS records under [DNS records](#dns-records) (apex and `www`). Then change `customDomains` in `infra/main.bicepparam` in two steps, committing and pushing to `main` each time:
   1. `'off'` → `'added'`: the host names are added to the app, without certificates.
   2. `'added'` → `'bound'`: Azure issues managed certificates and binds them with SNI. It does this only for host names that are already on the app, which is why the previous step comes first. This step also moves the admin sign-in's `AUTH_URL` (F-08) from the app's own address (`https://<fqdn>`, the `webFqdn` output) to `https://<domain>`, so the Google client needs both redirect URIs, `https://<fqdn>/api/auth/callback/google` and `https://<domain>/api/auth/callback/google`.

   Wait for each Deploy run to finish before the next step. Never set `customDomains` back. A lower value removes the host names or the certificates.
7. **Email domain.** Add the email records (see [DNS records](#dns-records)) and verify each one in the portal: Email Communication Service → Provision domains → the domain. When the domain, SPF and DKIM all show *Verified*, set `param linkEmailDomain = true` in `infra/main.bicepparam`, commit and push. **Never set it back to `false`.** `false` unlinks the domain, and email stops.
8. **Seed the database** (F-07). The deployment creates the seven containers (`content`, `portfolio`, `services`, `bookings`, `referrers`, `settings`, `holidays`) empty, and the site shows its error page until the launch content is in them. The seed script creates only the documents that are missing, so running it again is safe and keeps the photographer's edits. Keys are off on the account, so the script signs in with your Azure CLI sign-in (`COSMOS_AUTH=azure-cli`), which needs a data role on the account for the length of the run:
   ```
   account=$(az cosmosdb list -g <rg> --query "[0].name" -o tsv)
   me=$(az ad signed-in-user show --query id -o tsv)
   az cosmosdb sql role assignment create -g <rg> -a "$account" --scope "/" \
     --principal-id "$me" --role-definition-name "Cosmos DB Built-in Data Contributor"
   endpoint=$(az deployment group show -g <rg> -n main --query properties.outputs.cosmosEndpoint.value -o tsv)
   database=$(az deployment group show -g <rg> -n main --query properties.outputs.cosmosDatabaseName.value -o tsv)
   (cd source && COSMOS_AUTH=azure-cli COSMOS_KEY= COSMOS_ENDPOINT="$endpoint" \
     COSMOS_DATABASE="$database" npm run seed -w @wcs/server)
   ```
   The seed also stores the six launch photos (F-10) in the `portfolio` blob container of the photo storage account, so it needs `PORTFOLIO_BLOB_ENDPOINT` (or, for a local run, `PORTFOLIO_IMAGE_DIR`) beside the Cosmos settings, and your account needs the role Storage Blob Data Contributor on the storage account for the length of the run (remove it afterwards). The image store follows the same sign-in as the database: with `COSMOS_AUTH=azure-cli` it uses your Azure CLI account (no `AZURE_CLIENT_ID` needed); without it, the app's managed identity. Add to the command above:
   ```
   PORTFOLIO_BLOB_ENDPOINT=$(az deployment group show -g <rg> -n main --query properties.outputs.storageBlobEndpoint.value -o tsv)
   ```
   A new role can take a few minutes to apply. `COSMOS_KEY=` blanks an emulator key in `source/apps/web/.env.local`, which the script refuses beside `COSMOS_AUTH`. The script prints the counts per document type. Then open the home, contact and one policy page of the live site and check they show the content. If the `web` app was already running, restart its revision once (`az containerapp revision restart -n <app> -g <rg> --revision <revision>`): reads that found the containers empty before the seed stay cached for an hour. Remove your role when you are done:
   ```
   for id in $(az cosmosdb sql role assignment list -g <rg> -a "$account" \
       --query "[?principalId=='$me'].id" -o tsv); do
     az cosmosdb sql role assignment delete -g <rg> -a "$account" --yes --role-assignment-id "$id"
   done
   ```

**Earlier local emulator.** An emulator that ran before F-33 still holds the old `catalog` container, which the code no longer reads and nothing migrates. Remove it in the Data Explorer (`http://localhost:1234`: the `wcs` database, `catalog`, Delete Container) or remove and re-create the emulator container, then run `npm run seed -w @wcs/server` again; the seed creates the seven containers by itself.

**Portfolio images (F-10).** The `portfolio` blob container of the photo storage account is private and holds the processed portfolio photos (`<id>/<version>/web.jpg` and `thumb.jpg`). The web app reads and writes it with its own identity (Storage Blob Data Contributor), and serves the photos through the site's image route, so no storage address reaches a page. The web Container App gets the account's blob endpoint (the `storageBlobEndpoint` output) as the setting `PORTFOLIO_BLOB_ENDPOINT`; without it the portfolio has no image store and the app reports the missing variable. Locally, `PORTFOLIO_IMAGE_DIR` (a folder) is used instead.

**Recreating the resource group.** The Key Vault name is derived from the resource group, so it is the same for every group with the same name. Purge protection is on. After you delete the group, the vault stays soft-deleted for 90 days, and its name cannot be used. After you create the group again (step 1) and before you deploy into it, recover the vault, which keeps its secrets:
```
az keyvault list-deleted --query "[].name" -o tsv
az keyvault recover -n <vault>
```

## DNS records

Read the deployment outputs:

```
az deployment group show -g <rg> -n main --query properties.outputs
```

Use `--query properties.outputs.webFqdn.value -o tsv` to read a single value. `webFqdn` and `webVerificationId` are empty until the first push has created the `web` app.

| Host | Type | Value |
| --- | --- | --- |
| `@` (apex) | A | `webStaticIp` (static IP of the environment) |
| `asuid` | TXT | `webVerificationId` |
| `www` | CNAME | `webFqdn` (FQDN of the app) |
| `asuid.www` | TXT | `webVerificationId` |
| as shown in the portal | TXT | email domain verification |
| `@` | TXT | SPF, as shown in the portal |
| as shown in the portal (two records) | CNAME | DKIM, `selector1` and `selector2` |

To find the email records in the portal, open the Email Communication Service (`emailServiceName`) → Provision domains → `wildcaninestudios.com`. The `www` host redirects to the apex (F-03 AC-018).

- **One SPF record.** A domain may have only one SPF record. If the domain already has one (for example for the studio mailbox), add the `include:` from the portal to it instead of adding a second record.
- **CAA.** If the domain has any CAA record, add `0 issue "digicert.com"` at `@`. Container Apps managed certificates come from DigiCert, and without it they are neither issued nor renewed.

## Secrets

The templates hold only the **names** of the secrets. The apps reference each one in Key Vault through their managed identities. Values are never committed, logged, put in a parameter file, or typed on a command line (shell history).

| Key Vault secret | Used by | Filled in by |
| --- | --- | --- |
| `stripe-secret-key` | `web` | F-16 (Stripe deposit) |
| `stripe-webhook-secret` | `web` | F-16 (verified Stripe webhook) |
| `email-connection` | `web`, `jobs` (`EMAIL_CONNECTION`) | F-09 (email service) |
| `auth-secret` | `web` (`AUTH_SECRET`) | F-08 ([Admin sign-in](#admin-sign-in)) |
| `auth-google-secret` | `web` (`AUTH_GOOGLE_SECRET`) | F-08 ([Admin sign-in](#admin-sign-in), Google client secret) |
| `gallery-cookie-secret` | `web`, `jobs` (`GALLERY_COOKIE_SECRET`) | F-18 (client gallery: signs the unlocked cookie and derives the link tokens); `jobs` derives the links of the F-21 reminders |

To set a secret, read the value from a hidden prompt. `-o none` stops the CLI from printing the stored value back:

```
read -rs value
az keyvault secret set --vault-name <vault> -n stripe-secret-key --value "$value" -o none
unset value
```

For the first deployment, use any placeholder text as the value. Run the command again when the feature delivers the real value.

The value of `gallery-cookie-secret` (F-18) is a long random string, for example `openssl rand -base64 48`, read from a hidden prompt as above. Rotating it invalidates every gallery link already sent and every unlocked session: the photographer then sends each link again from the booking's Photos page. The wrong-password limit is held in the memory of the one web replica, so a restart clears the counters. `jobs` reads the same secret, so after a rotation refresh its references (command below) to keep the reminder links valid.

`SITE_URL` (F-16: the base of the Stripe return pages) is set by the template to the same address as `AUTH_URL`: the app's own address (`https://<fqdn>`) until `customDomains` is `bound`, then `https://<domain>`. The pay link in the email starts with `SITE_URL` too (the site URL in the studio settings, Content → Studio, is only the fallback when `SITE_URL` is not set), so the link and Stripe's return pages always share one origin. Once the domain is bound, the studio setting should still name the same origin, for example `https://wildcaninestudios.com`, because the other email links use it.

The apps read the latest version of each secret. `web` picks up a new value by itself within 30 minutes and restarts its active revisions. `jobs` caches the values for up to 24 hours; make it read them now:

```
jobs=$(az functionapp show -g <rg> -n "$(az deployment group show -g <rg> -n main --query properties.outputs.jobsAppName.value -o tsv)" --query id -o tsv)
az rest --method post --url "$jobs/config/configreferences/appsettings/refresh?api-version=2022-03-01"
```

## Email sending

The site sends its emails (F-09) through Azure Communication Services Email, from `Wild Canine Studios <info@wildcaninestudios.com>`. Both `web` and `jobs` read the connection string from the variable `EMAIL_CONNECTION`.

- **In Azure,** `EMAIL_CONNECTION` comes from the Key Vault secret `email-connection` ([Secrets](#secrets)). Set the real value from a hidden prompt (the connection string of the Communication Services resource, portal: Keys), replacing the placeholder, and make `jobs` read it now (command under Secrets). Sending works only once the email domain is verified and linked ([DNS records](#dns-records)).
- **Locally,** put the value in `source/apps/web/.env.local` (git-ignored; `.env.example` lists it, empty). It is optional: without it the app runs, and a send answers `not_configured`. A local test needs a real connection string, so a local run sends real email.
- **The texts** are not in code. Each email's subject and body (English and Spanish) are policy-style content in Cosmos DB, seeded once from `source/packages/server/seed/content/` and edited at **Content → Emails** in the admin area, with no deploy.
- **Check the verified domain.** In the admin area open **Content → Emails**, pick `booking-received` and click **Send a test to the studio inbox**. The test sends the saved text. "Test sent to the studio inbox." means the connection string works. Then confirm in the inbox that the message arrived, not in spam, from `info@wildcaninestudios.com`, with SPF and DKIM passed ("Show original" in Gmail). If it was refused as `not_configured`, the secret is missing or a placeholder; if the send fails, check that the domain shows as verified under the Email Communication Service (Provision domains).

## Signed release copies

The signed copy of each photo release (F-15) is rendered and emailed by a job. All of it is in `infra/main.bicep`; there is nothing to create by hand except the checks below.

- **The queue.** The photo storage account has the queue `release-copies` and its poison queue `release-copies-poison`. `web` sends one message per release (the release id) and `jobs` reads it.
- **The container.** The private `agreements` container of the same account holds the PDF copies. They are kept after the photos are deleted and nothing deletes them.
- **Roles.** The `web` identity has Storage Queue Data Message Sender (send only) and Storage Blob Data Contributor on the account; the `jobs` identity has Storage Queue Data Contributor and Storage Blob Data Contributor on it.
- **`web` settings:** `RELEASE_QUEUE_ENDPOINT` (the queue endpoint), `RELEASE_QUEUE_NAME` (`release-copies`) and `AGREEMENTS_BLOB_ENDPOINT`; the managed identity is `AZURE_CLIENT_ID`. No key or connection string.
- **`jobs` settings:** `RELEASE_QUEUE__queueServiceUri` (the queue endpoint), `RELEASE_QUEUE__credential` (`managedidentity`) and `RELEASE_QUEUE__clientId`. The queue trigger's connection is the prefix `RELEASE_QUEUE`, so these three are the whole connection. `AGREEMENTS_BLOB_ENDPOINT`, `COSMOS_ENDPOINT`, `COSMOS_DATABASE` and `EMAIL_CONNECTION` (the Key Vault reference under [Email sending](#email-sending)) are read by the job.
- **Retries.** A failed delivery is retried by the host; after 3 tries (`maxDequeueCount` in `source/apps/jobs/host.json`, shared with the `photo-previews` queue of F-17) the message moves to `release-copies-poison`.
- **Look at the poison queue.** Portal: the storage account, Data storage, Queues, `release-copies-poison`, then Peek. Or `az storage message peek --queue-name release-copies-poison --account-name <storage-account> --auth-mode login`. A message holds only a release id. Find that release in the admin booking page (Bookings): its copy shows as pending, and **Resend copy** queues it again. Delete the poison message afterwards. Needs the data role Storage Queue Data Contributor for your own account.
- **Check it.** Send a test booking request on the staging revision, then on the booking's admin page the copy shows as sent, and both signers have the PDF by email.
- **After deploying F-15** to a database seeded earlier, the old `booking-received` and `release-signing-request` texts stay (the seed never overwrites an edit): re-save both at Content → Emails.

## Session photos (F-17)

The photographer uploads session photos from the browser straight into the private `originals` container of the photo storage account, and a job makes the previews. All of it is in `infra/main.bicep`; nothing is created by hand.

- **Queue.** `photo-previews` and its poison queue `photo-previews-poison` on the same account. `web` sends (`PHOTOS_QUEUE_ENDPOINT`), `jobs` reads (`PHOTOS_QUEUE__queueServiceUri`, `PHOTOS_QUEUE__credential`, `PHOTOS_QUEUE__clientId`). Both use `PHOTOS_BLOB_ENDPOINT`; the roles are those of [Signed release copies](#signed-release-copies).
- **CORS.** The blob service allows `PUT` and `OPTIONS` (Put Block, Put Block List and their preflight) with the headers `content-type`, `x-ms-blob-content-type`, `x-ms-blob-type`, `x-ms-version`, `x-ms-date` and `x-ms-client-request-id`, from `https://<domain>` and `https://www.<domain>` only, with a max age of 600 seconds. The upload link is a short-lived user-delegation SAS that `web` issues.
- **Limitation.** CORS is set for the custom domain only. Open the admin area on the custom domain; uploads from the Container App's own `*.azurecontainerapps.io` address are refused by the browser. To test on that address, add it temporarily as an allowed origin in the portal (Storage account, Resource sharing (CORS)) and remove it afterwards: the next deployment resets the rules.

## Delivery (F-20)

After the balance is paid the client downloads the photos one by one or as a zip. The zip is built by a job. All of it is in `infra/main.bicep`; nothing is created by hand.

- **Queue.** `delivery-zip` and its poison queue `delivery-zip-poison` on the photo storage account. `web` sends (`DELIVERY_QUEUE_ENDPOINT`), `jobs` reads (`DELIVERY_QUEUE__queueServiceUri`, `DELIVERY_QUEUE__credential`, `DELIVERY_QUEUE__clientId`). A message holds only a booking id. After 3 tries (`maxDequeueCount` in `source/apps/jobs/host.json`) it moves to `delivery-zip-poison`.
- **Containers.** The private `originals` container (read by `jobs` for the zip and by `web` for single downloads) and `deliveries` (the zip, written by `jobs`, read by `web`). Both use `PHOTOS_BLOB_ENDPOINT`. Public blob access is off; the client gets a short-lived user-delegation SAS from `web`, which needs no key.
- **Roles.** The identities of `web` and `jobs` hold the data roles of [Signed release copies](#signed-release-copies) on the whole storage account (Storage Blob Data Contributor, which also allows the delegation key; queue roles), as for session photos. No new role is created, and no role is narrowed to one container: the zip job's identity can in principle write to `originals` too. The code only reads `originals` and writes `deliveries`; narrowing the roles is an open owner decision (F-20 progress, Deferred Findings).
- **Look at the poison queue.** Portal: the storage account, Queues, `delivery-zip-poison`, Peek. A message is a booking id; the admin booking page shows the zip as failed and can queue it again. Delete the poison message afterwards.

## Gallery lifecycle (F-21)

A daily timer in `jobs` (`gallery-lifecycle`) closes galleries whose 60 days are over, sends the reminders, and deletes the originals, previews and zips of galleries closed past the retention. All of it is in `infra/main.bicep`; nothing is created by hand.

- **Schedule.** The app setting `GALLERY_LIFECYCLE_SCHEDULE` is an NCRONTAB expression in UTC with six fields. The default is `0 0 3 * * *` (every day at 03:00 UTC), the template parameter `galleryLifecycleSchedule` of `infra/modules/jobs.bicep`. To change it, set the parameter in `main.bicep` and deploy, or edit the setting in the portal (Function App, Environment variables) and restart the app.
- **Other settings.** `SITE_URL` (the origin of the links in the emails: the same value as the one of `web`, passed from the `web` module) and `GALLERY_COOKIE_SECRET` (a Key Vault reference to the secret `gallery-cookie-secret` of [Secrets](#secrets), read by the jobs identity). It must be the same value as `web` uses, or the links in the reminders do not open the gallery. Rotating it invalidates every link ever sent.
- **Roles.** Deleting blobs needs no new role: the `jobs` identity already holds Storage Blob Data Contributor on the whole photo storage account (`originals`, `previews`, `deliveries`), which allows delete. No role is created or narrowed to a container.
- **Check.** Portal: Function App `jobs`, Functions, `gallery-lifecycle`, Monitor shows each run with counts and ids only. To run it at once, use Code + Test, Test/Run.

## Stripe

The $20 deposit (F-16) is paid through Stripe Checkout. The web app reads `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` from the Key Vault secrets `stripe-secret-key` and `stripe-webhook-secret` ([Secrets](#secrets)). `jobs` needs no Stripe setting. The hourly job `expire-deposits` needs nothing extra: it runs with the existing settings. `SITE_URL` is described under [Secrets](#secrets).

1. Create the Stripe account for the studio. Work in **test mode** first.
2. Set `stripe-secret-key` from a hidden prompt (the test secret key, Developers, API keys), using the pattern under [Secrets](#secrets).
3. Register the webhook endpoint (Developers, Webhooks, Add endpoint): `https://<domain>/api/stripe/webhook`, with the events `checkout.session.completed`, `refund.created`, `refund.updated` and `charge.refunded`. Copy the endpoint's signing secret and set it as `stripe-webhook-secret` from a hidden prompt.
4. Let `web` read the new values (it does within 30 minutes, or restart its revision).
5. Check in test mode: approve a test request, pay with the test card 4242 4242 4242 4242, and see the booking Confirmed. The Stripe webhook page shows the delivery answered 200.
6. The switch to live mode is the owner's step: repeat steps 2 and 3 with the live secret key and a live-mode endpoint, then pay one real deposit and refund it.

## GitHub setup

GitHub Actions signs in to Azure with OpenID Connect (OIDC). No client secret is stored anywhere.

1. Create an identity for GitHub. The commands below use a user-assigned identity; an app registration works the same way. Then add a federated credential for the `main` branch. That one subject covers the Deploy workflow and the Promote workflow, because Promote is started by hand from `main`. Some repositories send the subject with immutable ids, `repo:<owner>@<owner id>/<repo>@<repo id>:ref:refs/heads/main`; if the Deploy run fails at `azure/login` with `AADSTS700213`, the error shows the exact subject GitHub sent: use that value.
   ```
   az identity create -g <rg> -n wcs-id-github-prod
   az identity federated-credential create -g <rg> --identity-name wcs-id-github-prod -n main \
     --issuer https://token.actions.githubusercontent.com \
     --subject repo:<owner>/<repo>:ref:refs/heads/main \
     --audiences api://AzureADTokenExchange
   ```
2. Give the identity two roles on the resource group: **Contributor** and **Role Based Access Control Administrator**. The second is needed because the templates create role assignments.
   ```
   principal=$(az identity show -g <rg> -n wcs-id-github-prod --query principalId -o tsv)
   for role in "Contributor" "Role Based Access Control Administrator"; do
     az role assignment create --assignee-object-id "$principal" --assignee-principal-type ServicePrincipal \
       --role "$role" --scope "$(az group show -n <rg> --query id -o tsv)"
   done
   ```
   Contributor also covers pushing and deleting images: the registry uses registry-level role permissions (the default), where Contributor includes push, pull and delete.
3. Add the repository **variables**: Settings → Secrets and variables → Actions → Variables. They are variables, not secrets; none of them is a secret.

| Variable | Value |
| --- | --- |
| `AZURE_CLIENT_ID` | `az identity show -g <rg> -n wcs-id-github-prod --query clientId -o tsv` |
| `AZURE_TENANT_ID` | `az account show --query tenantId -o tsv` |
| `AZURE_SUBSCRIPTION_ID` | `az account show --query id -o tsv` |
| `AZURE_RESOURCE_GROUP` | `<rg>` |

You can also set them with the GitHub CLI, for example `gh variable set AZURE_RESOURCE_GROUP --body <rg>`.

4. Add the repository **secret** `ADMIN_EMAIL` (F-08): Settings → Secrets and variables → Actions → Secrets. Its value is the email of the studio's Google account, the only one allowed into the admin area. It is not a secret of access, but it is personal, so it never goes in a committed file such as `main.bicepparam`; as a secret, GitHub masks it in the logs. The Deploy workflow hands it to `infra/scripts/deploy-web.sh`, which passes it to the template as `adminEmail`. Set it from a hidden prompt with `gh secret set ADMIN_EMAIL` (the CLI reads the value without echoing it). Until it is set, the app gets an empty `ADMIN_EMAIL` and the admin sign-in answers "not configured".

## Admin sign-in

The photographer signs in to the admin area (`/admin`, F-08) with the studio's Google account, and only with that account. The sign-in needs a Google OAuth client, which needs no Azure, so it also works locally. Do these steps once, signed in to the Google Cloud Console (`console.cloud.google.com`) with the studio's Google account.

1. **Create the Google Cloud project.** Select a project → New project, named for example `wcs-admin`. It needs no billing account.
2. **Set up the consent screen.** APIs & Services → OAuth consent screen: user type **"External"**, publishing status **"Testing"**. Add the studio's Google account as the only **test user**. In "Testing" only test users can sign in, and the app needs no Google verification.
3. **Create the OAuth client.** APIs & Services → Credentials → Create credentials → OAuth client ID, application type **Web application**. Add every redirect URI the app returns to:
   - `http://localhost:3000/api/auth/callback/google` for local runs;
   - `https://<fqdn>/api/auth/callback/google`, the app's own address (`webFqdn` output), while `customDomains` is not yet `bound`;
   - `https://<domain>/api/auth/callback/google` for the site (`https://wildcaninestudios.com/...`) once `customDomains` is `bound` (First deployment step 6).

   Google then shows the **client ID** and the **client secret**. Copy the secret straight into `.env.local` and Key Vault (below); never paste it into a committed file, an issue or a chat.

4. **Generate `AUTH_SECRET`,** the random secret that signs the session cookie: `openssl rand -base64 32`. Use one value locally and a different one in Azure.
5. **Locally,** fill in the five sign-in variables in `source/apps/web/.env.local` (git-ignored; `source/apps/web/.env.example` lists them, empty): `ADMIN_EMAIL` the studio's Google account, `AUTH_SECRET` the generated secret, `AUTH_GOOGLE_ID` the client ID, `AUTH_GOOGLE_SECRET` the client secret, and `AUTH_URL` `http://localhost:3000`. Then `(cd source && npm run dev -w @wcs/web)` and open `http://localhost:3000/admin`.
6. **In Azure,** each value comes from one place; none is typed into a parameter file except the client ID:
   - `ADMIN_EMAIL`: the GitHub repository secret `ADMIN_EMAIL` ([GitHub setup](#github-setup) step 4);
   - `AUTH_GOOGLE_ID`: `param authGoogleId` in `infra/main.bicepparam` (the client ID is not a secret); commit and push it;
   - `AUTH_SECRET`: the Key Vault secret `auth-secret`;
   - `AUTH_GOOGLE_SECRET`: the Key Vault secret `auth-google-secret`;
   - `AUTH_URL`: set by the template from the site's address (`https://<fqdn>` before `customDomains` is `bound`, `https://<domain>` after).

   Set the two Key Vault secrets from a hidden prompt as under [Secrets](#secrets), replacing their placeholders. While a value is missing or still a placeholder, nobody can sign in: an empty one makes the sign-in page answer "not configured".

7. **Check it.** On the live site open `/admin` and sign in with the studio's account: the dashboard opens. Signing in with any other Google account is refused.

## Deploy and promote

**A push to `main`** starts the Deploy workflow (`.github/workflows/deploy.yml`):

1. `check` runs `source/scripts/task-check.sh`.
2. `build` builds the `web` image, tags it with the commit SHA and pushes it to the registry. It keeps the 10 newest tags, plus the tag of every active revision.
3. `deploy` runs `infra/scripts/deploy-web.sh`, which:
   - deploys `infra/main.bicep` with the image and the revision that are live now, so traffic stays where it is;
   - creates a new `web` revision with 0% of the traffic, labelled `staging`;
   - prints its URL: `https://<app>---staging.<environment domain>`.
4. `deploy` also deploys the `jobs` package to the Functions app.

**To check the staging revision,** open the URL from the end of the `deploy` job log in a browser.

**To promote it:** go to Actions → Promote → Run workflow (on `main`). `infra/scripts/promote.sh` gives the `staging` revision 100% of the traffic, then deactivates every other active revision. If no revision is labelled `staging`, it stops with a message and changes nothing.

**One run at a time.** Deploy and Promote share the concurrency group `deploy-production`, so only one of them runs at a time. GitHub keeps only one waiting run: if a newer run arrives, the queued run is cancelled. If that happens, start the cancelled run again.

## Going live

The order of the first push of F-14 to F-23 and F-34 to the live site. The base (steps 1 to 4 of [First deployment](#first-deployment)) is already done. Each step links to the section that has the commands; the checks of each step are in Part I of `spec/specifications/F-32-production-deployment/checklist.md`. Every live action (push, secret, DNS record, webhook, promote) is done by the owner or with the owner's word.

1. **Checks.** Run `source/scripts/task-check.sh` on `main`; it must end in `PASS`. The Deploy workflow runs it again as its `check` job.
2. **Secrets.** Replace each placeholder in Key Vault with its real value, from a hidden prompt and never on a command line ([Secrets](#secrets)). `web` reads the new values within 30 minutes, or restart its revision.
3. **Push to `main`.** The Deploy workflow checks, builds the image and creates the `web` revision labelled `staging` with 0% of the traffic, and deploys `jobs` ([Deploy and promote](#deploy-and-promote)). On the very first run there is no staging revision: the new image serves the site directly ([First deployment](#first-deployment), step 5).
4. **Staging revision.** Open the staging URL from the end of the `deploy` job log. The live site still serves the previous revision.
5. **Stripe webhook, test mode.** Register the endpoint on the live domain and set `stripe-webhook-secret` ([Stripe](#stripe), steps 1 to 5).
6. **Email.** Verify the email domain, then send the test email ([Email sending](#email-sending)).
7. **Seed again.** Run the seed as in [First deployment](#first-deployment), step 8, so the texts added by F-15 to F-22 and the client gallery text exist; it never overwrites an edit. Restart the `web` revision afterwards.
8. **Jobs.** Check that the functions of `jobs` are listed, including `gallery-lifecycle` ([Signed release copies](#signed-release-copies), [Session photos (F-17)](#session-photos-f-17), [Delivery (F-20)](#delivery-f-20), [Gallery lifecycle (F-21)](#gallery-lifecycle-f-21)).
9. **One test booking.** On the staging revision, take one booking from request to delivery with Stripe test cards, and the review.
10. **Promote.** Run the Promote workflow ([Deploy and promote](#deploy-and-promote)); the domain then serves the staging revision.
11. **Stripe live mode.** The owner's last step: repeat the key and webhook with live values, pay one real deposit and refund it ([Stripe](#stripe), step 6).

## Costs

The estimate in `architecture.md` §5 (Cost estimate) is **about $16–26 a month**:

| Item | Monthly |
| --- | --- |
| Container Apps, one replica of 0.25 vCPU / 0.5 GiB | about $4–6 |
| Container Registry Basic | about $5 |
| Functions (Flex Consumption) | $0 |
| Blob Storage (originals in cool tier, previews, zips) | about $7–12 |
| Outbound traffic | about $0–2 |
| Cosmos DB (free tier) | $0 |
| Log Analytics | $0 |
| Communication Services Email, Key Vault | under $1 |

- **Staging revision.** A staging revision that is not promoted keeps a second replica running. It adds about **$0.14 a day** until you promote it.
- **Logs.** The Log Analytics workspace has a daily cap of **0.15 GB**, which keeps it inside the 5 GB a month free allowance, and keeps logs for 30 days. Once the cap is reached, logging stops until the next day.
