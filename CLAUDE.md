# WildCaNineStudios — Claude Code

The website of Wild Canine Studios, a part-time, on-location pet photography studio in Buffalo Grove, IL: a portfolio, booking requests with a signed photo release and a $20 deposit, watermarked previews in a private client gallery, orders paid through Stripe, downloads while the gallery is open (60 days), and client reviews. English and Spanish. Hosted on Azure. TypeScript monorepo: Next.js app (pages and HTTP API), Azure Functions jobs, pure `core` (`spec/documents/architecture.md`).

Documents are **not** auto-loaded. Read only the part you need, with `grep -n '^## ' <file>` to find sections:

- Idea, decisions and open questions: `spec/documents/idea.md`
- Components, data flow, technology, decisions: `spec/documents/architecture.md`
- Feature list and dependencies: `spec/documents/features.md`
- Policies (booking, rules, release, liability, gallery, reviews, terms, privacy): the index and the notes for the attorney in `spec/documents/policies.md`; the texts are policy versions in Cosmos DB (decision 30), seeded from `source/packages/server/seed/content/{en,es}/policies/`
- Working process: `spec/documents/process.md`
- Screen wireframes per feature: `spec/design/features/F-XX-<slug>/` (one folder per feature, with its `screens.md`)

## Layout

```
source/apps/web/        Next.js: public site, client gallery, admin area, HTTP API
source/apps/jobs/       background jobs (Azure Functions): previews, zips, retention
source/packages/core/   domain model and rules (pure TypeScript)
source/packages/server/ adapters: Cosmos DB repositories, read and change functions, Blob Storage, Stripe, email
source/scripts/         task-check.sh: the check every task must pass
infra/                  Azure resources (Bicep) and deployment; runbook in infra/README.md
spec/documents/         project documentation
spec/specifications/    one folder per feature; F-00-template is the starting point
spec/design/features/   UX screens (SVG) per feature, approved before Plan and Build
.claude/                commands, agents and rules of the process
```

## Working rules

- Respect the dependency direction and module boundaries in `spec/documents/architecture.md` §1: `web → server → core`, `jobs → server → core`; `core` is pure (no I/O, no clock); browser code never imports `server`.
- Keep the three layers of `architecture.md` decision 30. Data: Zod schemas in `core`, and repositories in `server`, which are the only code that uses the Cosmos DB SDK. API: read and change functions in `server`, the only callers of the repositories; route handlers in `web/app/api/*` only wrap them. Presentation: pages and components call the read functions directly, never a repository, the SDK or the site's own HTTP API.
- Content (studio settings, page texts, policies, services and prices, portfolio) lives in the database, not in code, so a change needs no deploy; the launch content is seeded once from `source/packages/server/seed/content/`. Short interface labels stay in `source/apps/web/messages/*.json`.
- Money is integer cents, computed only in `core`. A payment changes state only on a verified Stripe webhook.
- Originals are never public: only server code issues short-lived SAS URLs, previews before payment and originals after.
- Client personal data (names, emails, addresses, pet details, signatures, release choices) and secrets of access (gallery passwords, gallery, signing and review link tokens) are never logged.
- Secrets (Stripe keys, webhook secret, email connection) live in Key Vault or the environment only. Never put them in source, a log line, a fixture or a commit.
- Every feature is `F-XX`; commit messages start with the feature ID.
- Never push, force, or rewrite history without being asked.

## Setup

Node.js 22 LTS or later (`source/.nvmrc`; `engine-strict` refuses older versions). The npm workspace root is `source/`. The infra tests compile the Bicep templates with the Azure CLI: install it and run `az bicep install` once (after that the tests run offline).

Local runs read the content from the Cosmos DB emulator in Docker (Linux vNext image, runs on ARM64). Copy `source/apps/web/.env.example` to `source/apps/web/.env.local` (git-ignored) and fill in the values there: `COSMOS_ENDPOINT=http://localhost:8081`, `COSMOS_DATABASE=wcs` and `COSMOS_KEY`, the emulator's well-known key from Microsoft's emulator documentation. The key goes only in `.env.local`, never in a committed file. `task-check.sh` does not need the emulator: its tests use the in-memory repositories. The database `wcs` has seven containers (`content`, `portfolio`, `services`, `bookings`, `referrers`, `settings`, `holidays`), which the seed creates by itself. An emulator from before F-33 still has the old `catalog` container: delete it in the Data Explorer (`http://localhost:1234`) or re-create the emulator container, then rerun `npm run seed -w @wcs/server`.

The admin sign-in (F-08) reads five more variables from `.env.local`: `ADMIN_EMAIL` (the one Google account allowed to sign in), `AUTH_SECRET` (a generated random secret), `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` (the Google OAuth client) and `AUTH_URL` (`http://localhost:3000` locally). Where each value comes from: the runbook step ["Admin sign-in"](infra/README.md#admin-sign-in) in `infra/README.md`. The values go only in `.env.local`, never in a committed file.

Email sending (F-09) reads `EMAIL_CONNECTION`, the Communication Services connection string, from `.env.local`; it is never put in a committed file. It is optional locally: without it the app runs, a send answers `not_configured`, and the admin test send says so. The email texts are in the database (seeded) and are edited at Content → Emails; where the connection string comes from: the runbook section ["Email sending"](infra/README.md#email-sending) in `infra/README.md`. The booking form (F-14) works without it: the receipt and the studio notification are then not sent, and the request is still stored.

The portfolio (F-10) stores each photo's web size and thumbnail in an image store. Locally set `PORTFOLIO_IMAGE_DIR` in `.env.local` to an absolute folder path, for example `<repository>/source/apps/web/.portfolio-images` (that folder is git-ignored; use an absolute path so the app and the seed script, which run from different folders, share one folder). In Azure `PORTFOLIO_BLOB_ENDPOINT` is used instead (`infra/README.md`). The upload is resized by the web app with `sharp`; originals are never stored. The seed script also stores the launch photos in this store, so run it with the variable set (rerunning is safe).

The signed copies of the release (F-15) need two more local pieces, both optional: without them the app runs, a booking request stores its release, and the copy stays pending (the admin can resend it). **Azurite** is the local queue and the Functions host storage: `docker run --rm --detach --name azurite --publish 10000:10000 --publish 10001:10001 --publish 10002:10002 mcr.microsoft.com/azure-storage/azurite`. In `.env.local` set `RELEASE_QUEUE_CONNECTION=UseDevelopmentStorage=true` (the queue the web app sends to; `RELEASE_QUEUE_NAME` defaults to `release-copies`; in Azure `RELEASE_QUEUE_ENDPOINT` with the managed identity is used instead) and `AGREEMENTS_DIR`, an absolute git-ignored folder for the PDF copies, for example `<repository>/source/apps/web/.agreements` (in Azure `AGREEMENTS_BLOB_ENDPOINT` is used instead). The job that renders and emails the copies runs in `apps/jobs`: copy `source/apps/jobs/local.settings.example.json` to `source/apps/jobs/local.settings.json` (git-ignored) and fill in `COSMOS_KEY`, `EMAIL_CONNECTION` (optional) and `AGREEMENTS_DIR`, the same folder as the web app's; its `RELEASE_QUEUE` holds the Azurite connection string the queue trigger reads. `npm run build` (in `source/`) compiles `core`, `server` and then `jobs` to `dist/` (decision 42: the packages' `exports` name their compiled files, so `task-check.sh` and the Docker and deploy builds run `npm run build:packages` first); the jobs package has no start script, so run the Azure Functions Core Tools command `func start` in `source/apps/jobs` after the build. Verified on 2026-12-11: `node` loads the built `dist/index.js` and `func start` (Core Tools 4.16) lists `release-copy: queueTrigger`; a test in `source/apps/jobs/test/built-entry.test.ts` loads the built entry under Node on every check. A message delivered through Azurite and the sent mail are not yet verified (the manual checklist). `npm run seed -w @wcs/server` also builds first and runs `dist/seed/run.js`. A name in a non-Latin script is drawn as `?` on the PDF copy, with a note (the stored release keeps the exact name). A database seeded before F-15 keeps the old `booking-received` and `release-signing-request` email texts: re-save both at Content → Emails, or reset the emulator and rerun the seed. The manual checks of the release are in `spec/specifications/F-15-session-rules-and-photo-release/checklist.md`.

Session photos (F-17) are uploaded from the browser straight into blob storage, and a queue-started job in `apps/jobs` makes the watermarked previews. Locally both use the **Azurite** of the F-15 notes (blobs on port 10000, queues on 10001; the same `docker run` command). In `source/apps/web/.env.local` set `PHOTOS_BLOB_CONNECTION=UseDevelopmentStorage=true` (originals and previews; in Azure `PHOTOS_BLOB_ENDPOINT` with the managed identity is used instead) and `PHOTOS_QUEUE_CONNECTION=UseDevelopmentStorage=true` (the queue the web app sends to; `PHOTOS_QUEUE_NAME` defaults to `photo-previews`; in Azure `PHOTOS_QUEUE_ENDPOINT`). With the Azurite connection string the app creates the `originals` and `previews` containers and the queue on first use (in Azure the infrastructure owns them and the app never creates them). The browser uploads straight to Azurite from `http://localhost:3000`; whether Azurite lets that cross-origin `PUT` through without a CORS rule is not yet verified (the manual checklist). If the browser blocks the upload for CORS, add a rule for that origin once, for example `az storage cors add --services b --methods PUT OPTIONS --origins http://localhost:3000 --allowed-headers '*' --exposed-headers '*' --max-age 3600 --connection-string UseDevelopmentStorage=true`, or in Azure Storage Explorer. In `source/apps/jobs/local.settings.json` (copy of `local.settings.example.json`) `PHOTOS_QUEUE` holds the Azurite connection string the queue trigger reads and `PHOTOS_BLOB_CONNECTION` the blob connection; fill `COSMOS_KEY` as for F-15. Run the preview job like the release job: `npm run build` in `source/`, then `func start` in `source/apps/jobs`; it lists `photo-preview: queueTrigger`. The page is `/admin/bookings/<id>/photos` for a confirmed booking (the gallery not yet published). Accepted files are JPEG, PNG and WebP of any size; HEIC is not accepted (convert it to JPEG first). Without `PHOTOS_QUEUE_CONNECTION` the app runs, uploads are kept, the page says that previews are not set up and each photo stays Processing; without `func start` running it also stays Processing. A photo has the states `uploading`, `processing`, `ready` and `failed` (a reason code); a failed preview is tried 3 times, then the message goes to `photo-previews-poison`. The Azure side is in `infra/README.md` under "Session photos (F-17)". The manual checks and a local walkthrough are in `spec/specifications/F-17-session-upload-and-previews/checklist.md`.

Payments (F-16) read `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and `SITE_URL` (`http://localhost:3000` locally) from `.env.local`. Use test-mode keys only locally, and never put a key in a committed file. Run `stripe listen --events checkout.session.completed,refund.created,refund.updated,charge.refunded --forward-to localhost:3000/api/stripe/webhook` (Stripe CLI): it prints the signing secret to use as `STRIPE_WEBHOOK_SECRET`. Without them the app runs; the pay page and the approve action say that payments are not set up. The pay link in the approval email starts with `SITE_URL` (so locally it opens `http://localhost:3000/pay/<token>`); without `SITE_URL` it uses the site address of the studio settings. In Azure, `SITE_URL` and that studio setting must name the same origin. A database seeded before F-16 keeps the old email texts: re-save `booking-declined`, `booking-cancelled-by-studio` and `booking-cancelled-by-client` at Content → Emails. The manual checks are in `spec/specifications/F-16-booking-approval-and-deposit/checklist.md`.

The client gallery (F-18) sends two emails: `gallery-published` (link and password; also sent when the studio changes the password) and `gallery-access-resent` (link only; the client keeps the password from the first email). A database seeded before F-18 keeps the old texts, and `gallery-published` lacks the `password` placeholder: re-save `gallery-published` and `gallery-access-resent` at Content → Emails, or reset the emulator and rerun the seed.

The client gallery (F-18) reads `GALLERY_COOKIE_SECRET` from `.env.local`, a long random value that signs the unlocked-session cookie (placeholder in `source/apps/web/.env.example`; never in a committed file, in Azure from Key Vault). It also derives each gallery link token (an HMAC of the booking id), so the link can be shown and mailed again; rotating the secret invalidates every issued link and cookie (old links no longer match). Without it the gallery cannot be opened or published. Rate limiting of wrong passwords is held in memory (`architecture.md` decision 45). A database seeded before F-18 keeps the old email texts and has no `gallery` page text: re-save `gallery-published` and `gallery-access-resent` at Content → Emails, and rerun `npm run seed -w @wcs/server` for the page text. Try it locally with the F-17 setup (Azurite, `func start`): publish at `/admin/bookings/<id>/photos`, then open the link (`/en/gallery/<token>`). The wrong-password counters are in memory: restart the dev server to clear a lock. The manual checks are in `spec/specifications/F-18-client-gallery/checklist.md`.

Payment of the balance (F-19) needs no new variable: it uses the Stripe and gallery variables above, and the same `stripe listen` command (`checkout.session.completed` already marks the balance paid). The order needs the gallery to be published through F-18. The client's selection is saved on each tick. If the included photos cover the selection the balance is zero and Confirm delivers at once, with no Stripe call. An unpaid Checkout is voided when the selection changes; a payment that still arrives for a voided session is applied for the amount frozen with it. The manual checks are in `spec/specifications/F-19-photo-selection-and-final-payment/checklist.md`.

Delivery (F-20) uses the F-17 and F-18 setup (Azurite, the Cosmos emulator, a published gallery) and one new variable: `DELIVERY_QUEUE_CONNECTION=UseDevelopmentStorage=true` in `source/apps/web/.env.local` (the queue the web app sends to; `DELIVERY_QUEUE_NAME` defaults to `delivery-zip`; in Azure `DELIVERY_QUEUE_ENDPOINT`). In `source/apps/jobs/local.settings.json` (copy of `local.settings.example.json`) `DELIVERY_QUEUE` holds the Azurite connection string the queue trigger reads. The delivery store (the zips) reuses `PHOTOS_BLOB_CONNECTION` (Azurite), so there is no folder to set. Run the job like the others: `npm run build` in `source/`, then `func start` in `source/apps/jobs`; it lists `delivery-zip: queueTrigger`. Without the queue the app runs, a single Download still works and the zip stays Preparing; without `func start` running it also stays Preparing. A database seeded before F-20 keeps the old `delivery` email text, which had `{downloadLink}`: the send is then recorded as `text_missing` and does not block delivery. Rerun `npm run seed -w @wcs/server` or re-save the `delivery` text at Content → Emails. The admin delivery panel is on `/admin/bookings/<id>/photos`. The manual checks are in `spec/specifications/F-20-delivery/checklist.md`; none of them is verified yet.

The client gallery page (F-18) reads its back-up advice from the new `gallery` page text (seeded from `source/packages/server/seed/content/{en,es}/gallery.md`; edit it at Content → Pages, "Client gallery"). A database seeded before F-18 has no such document: rerun `npm run seed -w @wcs/server` (safe to rerun) or the unlocked gallery page fails to read it.
```
az bicep install                       # Bicep for the infra tests (once, with the Azure CLI installed)
(cd source && npm ci)                  # install dependencies (once, and after the lock file changes)
source/scripts/task-check.sh           # type check, lint, format check, tests and build; last line `PASS — tests: …`
docker run --rm --detach --name cosmos-emulator --publish 8081:8081 --publish 1234:1234 mcr.microsoft.com/cosmosdb/linux/azure-cosmos-emulator:vnext-preview
cp source/apps/web/.env.example source/apps/web/.env.local  # then fill in the values (above)
(cd source && npm run seed -w @wcs/server)       # load the launch content and the launch photos into the emulator and the image store (reads apps/web/.env.local; safe to rerun)
(cd source && npm run test:cosmos -w @wcs/server) # repository contract tests against the emulator only
(cd source && npm run dev -w @wcs/web) # run the web app locally (http://localhost:3000)
```

## Commands and agents

Commands in `.claude/commands/`: `/research`, `/specify`, `/ux`, `/plan`, `/implement`, `/review`, `/test`, `/commit`, `/pipeline`. The UX step (`/ux`) draws the feature's screens as SVG under `spec/design/features/F-XX-<slug>/` after Specify, reviews them with the `usability` agent and then the `visual` agent, and waits for the user's approval before Plan and Build. Agents in `.claude/agents/`: `usability`, `visual` (UX review), `implement` (builds one task, UI tasks from the approved screens), `review`, `test` (verify mode). Details in `spec/documents/process.md`.

Commands and agents run only in a git repository on `main` with a clean tree.

## Rules

Read per task (not auto-loaded):

- Any code: `.claude/rules/general.md`
- Writing tests and acceptance criteria: `.claude/rules/qa.md`
- TypeScript code (all workspaces): `.claude/rules/typescript.md`
- Pages, components and stylesheets of `web` (CSS Modules, tokens, breakpoints, texts from the message files): `.claude/rules/ui-styling.md`
- Other area rules: add them to `.claude/rules/` when a feature needs them and list them here.
