# WildCaNineStudios — Features

Status: draft (2026-12-02), drafted from `idea.md` and updated the same day from the photographer's brainstorm (holiday minis, the signed release, reviews, policy pages and referral codes moved into the MVP; features from F-03 on renumbered; on 2026-12-05 "Content in the database" was added as F-07 and the features from the old F-07 on renumbered by one); needs the owner's review. Status as of 2026-12-07 (from each feature's `progress.md`): the features marked ✅ Complete are done; F-03 is ⛔ Blocked in Verify until the Azure resources exist (see its `progress.md`); the rest are ⏳ Pending. Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ⛔ Blocked. Each feature gets its own specification (stories, screens, plan) when it is started, in the order below. The IDs are the build order: MVP first, then post MVP. A feature marked **Not planned** cannot be run by the commands.

Modules (the "Where" of each feature) are those of `architecture.md` §1: `core`, `server` (adapters), `web` (Next.js: public site, client gallery, admin area and the HTTP API), `jobs` (Azure Functions) and `infra`.

## 1. MVP

| ID | Title | Status | Depends on |
|---|---|---|---|
| F-01 | Project scaffolding: workspace, TypeScript strict, lint, format, Vitest, `task-check.sh` | ✅ Complete | — |
| F-02 | Brand identity and clickable prototype: logo, palette, type, watermark, an HTML prototype of the site for the photographer's approval | ✅ Complete | — |
| F-03 | Azure infrastructure and deployment: Bicep, custom domain, backups, CI/CD | ✅ Complete | F-01 |
| F-04 | Domain model: services, prices, totals, holiday slots, releases, booking and order states, gallery window, reviews | ✅ Complete | F-01 |
| F-05 | Site frame and languages: layout, navigation, footer, English and Spanish | ✅ Complete | F-01, F-02 |
| F-06 | Public pages: home, services and prices, about, FAQ, contact, policy pages, local search setup | ✅ Complete | F-04, F-05 |
| F-07 | Content in the database: studio settings, page texts, policy versions, services and prices, featured photos in Cosmos DB, with the data, API and presentation layers | ✅ Complete | F-03, F-06 |
| F-08 | Admin sign-in and admin frame | ✅ Complete | F-03, F-05, F-07 |
| F-09 | Email service: bilingual templates, sending from the studio's domain | ✅ Complete | F-03, F-04 |
| F-10 | Portfolio: admin management and the public portfolio with filters | ✅ Complete | F-07, F-08 |
| F-11 | Service and price settings in the admin area | ✅ Complete | F-07, F-08 |
| F-12 | Holiday mini sessions: dates and slots in the admin area, the holiday offer on the home page | ✅ Complete | F-06, F-11 |
| F-13 | Referral program: referrers, codes and shares in the admin area, the 10% discount, payouts | ✅ Complete | F-04, F-08 |
| F-14 | Booking request: the request form, receipt and photographer notification | ✅ Complete | F-06, F-09, F-12, F-13 |
| F-15 | Session rules and photo release: acceptance, release choice, electronic signature, signed copies, releases for other adults | ✅ Complete | F-14 |
| F-16 | Booking approval and deposit: approve, decline, Stripe deposit, cancellations and refund | ✅ Complete | F-08, F-15 |
| F-17 | Session upload and watermarked previews | ✅ Complete | F-03, F-16 |
| F-18 | Client gallery: private link and password, previews, publish and email | ✅ Complete | F-17 |
| F-19 | Photo selection and final payment: service, extras, Stripe balance | ✅ Complete | F-11, F-18 |
| F-20 | Delivery: downloads while the gallery is open, single photos and zip, delivery email | ✅ Complete | F-19 |
| F-21 | Gallery closing, restoring and retention | ✅ Complete | F-20 |
| F-22 | Reviews: invitation, submission, moderation by the policy, public reviews page | ✅ Complete | F-09, F-20 |
| F-23 | Admin dashboard: bookings, due dates, signatures, orders, payments, referral shares and reviews at a glance | ✅ Complete | F-16, F-19, F-22 |
| F-31 | Portfolio filters managed in the admin area | ✅ Complete | F-10 |
| F-32 | Production deployment: the production resources from the runbook, the launch content, the studio's domain with HTTPS, the email domain, the staging and promote pipeline on the live site | ⏳ Pending | F-03 |
| F-33 | One Cosmos DB container per entity: `services`, `bookings`, `referrers`, `settings`, `holidays` (owner, 2026-12-10); replaces the shared `catalog` container | ✅ Complete | F-03, F-14 |
| F-34 | Admin Sessions: a calendar of the approved bookings with a paid deposit, each leading to its photos; the Photos link on the booking page becomes a button (owner, 2026-12-18) | ✅ Complete | F-16, F-17, F-23 |

## 2. Post MVP

| ID | Title | Status | Depends on |
|---|---|---|---|
| F-24 | Studio sessions (as well as on location) | ⏳ Pending | F-16 |
| F-25 | Client cancellation and rescheduling from the client's own link | ⏳ Pending | F-16 |
| F-26 | Prints and products ordered online through a print lab, with Illinois sales tax | ⏳ Pending | F-20 |
| F-27 | Gift cards and other discount codes | ⏳ Pending | F-19 |
| F-28 | Reminders by SMS and calendar sync | ⏳ Pending | F-16 |
| F-29 | Client accounts with session and order history | ⏳ Pending | F-20 |
| F-30 | Blog and more search engine pages | ⏳ Pending | F-06 |

## 3. Descriptions

### F-01 — Project scaffolding

**Scope:** npm workspaces for `source/apps/web` (Next.js), `source/apps/jobs` (Azure Functions), `source/packages/core` and `source/packages/server`; TypeScript strict settings shared by all; ESLint and Prettier; Vitest in each workspace with one smoke test; `source/scripts/task-check.sh` running type check, lint, format check and tests and failing on any missing step; `.claude/rules/typescript.md`; the setup lines in `CLAUDE.md` and `README.md`.
**Where:** workspace root, all modules.

### F-02 — Brand identity and clickable prototype

**Scope:** the Wild Canine Studios brand, led by the pet focus and the name, warm, friendly, clean and uncluttered (idea decisions 9, 22, 26): logo (full and a small mark), colour palette with contrast checked, type scale, the watermark (logo and name, its size, place and opacity on light and dark photos), and a UI reference page (buttons, fields, cards, galleries, notices) for every later screen. The brand is shown in a **clickable HTML prototype** of the site that the owner shows to the photographer for approval: the public pages (home with the holiday offer, portfolio with filters, services and prices, about, reviews, FAQ, contact, policy pages) and the client's path (booking request with the rules, release and signature, the release for another adult, gallery with watermarked previews, selection, payment, download, closed gallery, review), on desktop and phone, with sample content, labelled placeholders for anything not supplied (idea decision 35), and no real back end. Later features take their look from the approved prototype.
**Deliverable:** static HTML, CSS and a little JavaScript in `spec/design/features/F-02-brand-identity/prototype/`, opened from `index.html` with no build step and no server; no application code under `source/`.
**Where:** design only. Phases: Specify → UX (the prototype is the screens) → Complete; Plan and Build are ➖ Not needed.

### F-03 — Azure infrastructure and deployment

**Scope:** research and choose the database, confirm the Container Apps rates, the idle billing and the cost estimate against the pricing calculator (`architecture.md` §4, §5, decision 9); a Dockerfile for the Next.js standalone output; Bicep for the Container Apps environment and app (web, one replica of 0.25 vCPU and 0.5 GiB, custom domain with a free managed certificate), the Functions app (jobs), Storage (containers private, soft delete for backups, idea decision 36), the database with its backups, Communication Services Email, Key Vault and managed identity; the custom domain with HTTPS; GitHub Actions running `task-check.sh` and building and pushing the image and deploying on push to `main`; a staging revision. *(Amended 2026-12-10: the budget alert left the templates, the owner keeps the budgets; the resources are named `wcs-<type>-<env>`; the checks that need the real deployment moved to F-32.)*
**Where:** `infra`.

### F-04 — Domain model

**Scope:** the entities and the state machine of `architecture.md` §3; service and price rules; order totals in cents (service, referral discount, deposit credited, extras, balance); referral shares owed; holiday slots (free, held, booked); the release choices and who must sign (client, guardian for a child, each other adult); allowed transitions and who may make them; the gallery window (60 days from publishing), restoring, and the storage period; review states and the allowed removal reasons; delivery due dates (7 days, or the holiday delivery date); input validation for every request shape (booking request, signature, approval, selection, review); the service-area statement as data.
**Where:** `core`.

### F-05 — Site frame and languages

**Scope:** the shared layout from the brand (header with logo, navigation and the "Book a session" button; footer with email, phone, Instagram, service area and links to the policy pages), mobile first, from phone to desktop; English at `/` and Spanish at `/es/` (`next-intl`), a language switch on every page that keeps the current page; English by default (idea decision 21); all texts kept in one place per language; the Spanish texts written by Claude (idea decision 16).
**Where:** `web`.

### F-06 — Public pages

**Scope:** home (headline, best photos, services, the "Book a session" action, a place for the holiday offer filled by F-12), services and prices (Holiday mini, Gotcha Day, Standard, extra photo, prints on request, deposit and its refund rule, delivery times, read from the service data), about the photographer (the owner's text, or a labelled placeholder), FAQ and "what to prepare for the session", contact (email, phone, Instagram, service area); the eight policy pages: booking policies, session rules and safety, liability, photo release, gallery and download rules, review policy, site terms, privacy (idea decisions 29–33), marked as drafts until the attorney's review; image descriptions on every photo; basic local search setup: titles and descriptions, the business as structured data (LocalBusiness), a sitemap and robots file (idea decision 36). In both languages.
**Content management:** pages that show data (services and prices, the holiday offer, portfolio photos, reviews) read it from the database, edited in the admin area by their own features (F-10, F-11, F-12, F-22), and are revalidated when it changes. Written text (the home headline and intro, about, FAQ, what to prepare, contact text, the policy texts) was written as Markdown files in the repository, one per page and language, read at build time so the pages stay static; F-07 moved it into the database (decision 30), and the files are now the seed data in `source/packages/server/seed/content/en/…` and `seed/content/es/…`, policies under `seed/content/{en,es}/policies/<id>.md`. Each policy file carries its `version` and `status` (draft or reviewed) in front matter: the draft banner comes from `status`, and the version is what a signature records (F-15), so a published version never changes and git keeps the history. The policy texts moved from `spec/documents/policies.md` into these files and are now policy versions in the database, seeded from `source/packages/server/seed/content/en/policies/<id>.md` and `seed/content/es/policies/<id>.md`; `policies.md` keeps the index pointing to them and the notes for the attorney. Studio details shown on several pages (email, phone, Instagram, the owner's placeholders) live in one studio settings module, like `SERVICE_AREA` in `core`. Short interface labels stay in `messages/*.json` (F-05). A Markdown renderer is added to `architecture.md` §5 before code depends on it. Editing written text in the admin area is not in the MVP.
_Superseded on 2026-12-05 by F-07: the written text, the policies and the studio settings move from the repository to the database, so a change needs no deploy. F-06 is complete as built; F-07 changes where its pages read from._
**Where:** `web`, `core` (studio settings).

### F-07 — Content in the database

**Scope:** everything the public pages show moves to Cosmos DB, so a change (a phone number, a policy text, a price) is live without a deploy: the studio settings (name, email, phone, Instagram handle, owner's first name, site address, service area), the written page texts (home, services notes, about, FAQ, what to prepare, contact; Markdown, English and Spanish in one document), the policies as versions (both languages in one document; `draft`, `published` or `retired`; a published version is never edited, a change is a new version, and the signed text of a release stays readable, F-15), the services and pricing settings, and the featured portfolio photos. Three layers (`architecture.md` decision 30): the **data layer** describes each document with a Zod schema in `core` and stores it through one repository per document type in `server`, the only code that uses the Cosmos DB SDK, each with an in-memory implementation for tests and local work; the **API layer** is a set of read and change functions in `server` (changes are validated by `core`, written through the repositories, and revalidate the affected pages) with thin route handlers in `web/app/api/*` (public reads; changes refused until F-08 adds the admin role, so in this feature they are only reachable from the seed script); the **presentation layer** is the pages and components, which call the read functions directly (no HTTP call to the site itself) and never a repository or the SDK, enforced by lint. Public pages are rendered on the first request and cached, and revalidated on a change, so the build needs no database. A seed script loads the F-06 Markdown files (moved to `source/packages/server/seed/content/{en,es}/`), `STUDIO`, `SERVICE_AREA`, `LAUNCH_SERVICES`, `DEFAULT_PRICING_SETTINGS` and the featured photos into the database once, after which the content files and the in-memory launch data leave the site's code (kept as test fixtures). Short interface labels stay in `messages/*.json`. Editing screens are not in this feature: F-08 adds the admin role, and the screens that edit settings, texts and policies are part of F-08's admin area; F-10 and F-11 edit the portfolio and the services through the same functions.
**Where:** `core` (document schemas and rules), `server` (repositories, read and change functions, seed script), `web` (route handlers, pages switched to the read functions, revalidation), `infra` (the containers and the `web` identity's data role).

### F-08 — Admin sign-in and admin frame

**Scope:** sign-in for the photographer only, with the studio's Google account (allow-list of one), sign-out, every admin page and admin API refused without the role; the admin layout and navigation (Dashboard, Requests, Sessions, Holiday dates, Portfolio, Services, Referrals, Reviews, Content); the Content section edits the studio settings, the page texts and the policy versions (create a draft, publish it) through the F-07 change functions, in both languages.
**Where:** `web`, `infra`.

### F-09 — Email service

**Scope:** sending through Communication Services Email from info@wildcaninestudios.com with the domain verified; templates in English and Spanish, chosen by the client's language; attachments (the signed copy of a release, F-15); a template for each message the MVP sends (listed by the features that send them); photographer notifications to the same inbox; no email content or address in logs; a fake sender for tests. Setup of `EMAIL_CONNECTION` and the check of the verified domain: `infra/README.md`, "Email sending".
**Where:** `server`, `infra`.

### F-10 — Portfolio

**Scope:** admin: uploading portfolio images, a description of each image (for screen readers) and a caption in both languages, the filters each image belongs to (Dogs, Pets with People, Holiday, Gotcha Day; one or more), publish and unpublish, order, best photos for the home page; public: one portfolio page with the filters, web-size images only, and a larger view. Originals are never served. Only the studio's real work is shown (idea decision 35); the admin shows the release choice of a session when an image comes from one.
**Where:** `web`, `server`.

### F-11 — Service and price settings

**Scope:** the photographer edits services (names and descriptions in both languages, session length, photo count, price, active, order), the deposit amount, the extra photo price and the delivery time; the launch values of idea decision 17 as the initial data; a change never alters a booking or order already priced.
**Where:** `web` (admin), `server`, `core`.

### F-12 — Holiday mini sessions

**Scope:** the photographer adds holiday dates (date, one or more time windows each with a start and end time, each window one session, delivery date) and sees each slot as free, held or booked; can close a slot; the home page and the services page show the current holiday offer (dates and delivery date) when one is published, and nothing when none is; the booking form offers the free slots for the Holiday mini (F-14).
**Where:** `web` (admin and public), `server`, `core`.

### F-13 — Referral program

**Scope:** the photographer adds referrers (name, contact, code, share as a percentage, active) and sees, per referrer, the bookings that came from their code, the shares owed (earned when a referred booking's balance is paid; none for cancelled or unpaid bookings) and the payouts recorded; records a payout (date, amount; paid outside the site); sets the discount rate (10% at launch). A code is unique, case-insensitive and can be turned off; a turned-off code no longer gives the discount to new requests. The discount applies to the service price only (idea decision 37).
**Where:** `web` (admin), `server`, `core`.

### F-14 — Booking request

**Scope:** the request form: service; preferred date and time (one to three for Gotcha Day and Standard; one free slot for the Holiday mini); session location with the service-area note; client name, email and phone; one or more pets, each with name, breed and age; behaviour or health concerns; referral code (optional; a valid code is confirmed in the form with "10% off", an unknown one shows an error; F-13); notes, including a request for a prints quote; confirmation that the person is 18 or older; language; validation; spam protection; the request stored as `requested`, holding the chosen slot; a receipt email to the client and a notification to the photographer. The rules and release section of the form is F-15.
**Where:** `web`, `server`, `core`.

### F-15 — Session rules and photo release

**Scope:** in the booking form: accepting the session rules (linked to the booking policies), the release choice (Private, Pet only, Portfolio only, Full promotion; nothing preselected), the optional partner or shelter sharing checkbox with the partner's name, the signer's role when a child is in the photos (parent or guardian), the names and emails of other adults in the photos, and the electronic signature (typed full name and consent); for each other adult, an emailed link to a signing page with the same choices; a dated copy of each signed form (the exact text, the choices, name, date and text version) stored as a PDF and emailed to the signer; the admin sees each booking's release choices and which signatures are missing, and records a change received in writing (with its date, for future use only). Signed copies are kept for legal reasons after the photos are deleted (idea decision 32).

**Decisions:** `architecture.md` decision 41 (the job and queue for the copies, one-time signing links, minimal admin pages `/admin/bookings`, limits of 5 children and 5 adults, signed text versions, rollback, written changes, retention); the new studio message `release-signed-notice`.

**Where:** `web`, `server`, `core`, `jobs`.

### F-16 — Booking approval and deposit

**Scope:** admin list and detail of requests (with the release status); approve with the agreed time, or decline with an optional message (a held holiday slot is freed); on approval a Stripe Checkout payment link for the $20 deposit by email; the verified webhook confirms the booking and emails both sides; an unpaid deposit link expires; the photographer records a cancellation by the client (deposit kept) or cancels the booking (deposit refunded through Stripe), each with an email.
**Where:** `web` (admin), `server`, `core`, `jobs` (the hourly `expire-deposits` timer). Decisions D1–D7 are in `architecture.md` §6 decision 43.

### F-17 — Session upload and watermarked previews

**Scope:** the photographer uploads any number of originals of any size to a confirmed session, straight to Blob Storage, with progress and retry; the session shows its delivery due date; each original gets a web-size preview with the watermark of F-02; the session shows each photo's state (uploading, processing, ready, failed) and allows removing a photo before the gallery is published.
**Where:** `web` (admin), `jobs`, `server`, `infra`.

### F-18 — Client gallery

**Scope:** the photographer publishes the gallery; the client gets an email with the private link and the password; the gallery page asks for the password, then shows previews only, with the service, how many photos to choose, the date the gallery closes and the advice to back up; the gallery rules (idea decision 30) are linked; wrong passwords are rate-limited; the photographer can send the link again or change the password.
**Where:** `web`, `server`, `core`.

### F-19 — Photo selection and final payment

**Scope:** the client selects photos up to the service's count; sees the extra photo option with its price; sees the total (service − 10% referral discount when the booking has a code − $20 deposit + extras); the referrer's share is recorded when the balance is paid; pays the balance through Stripe Checkout; the verified webhook marks the order paid; a selection can be changed until payment.
**Where:** `web`, `server`, `core`.

### F-20 — Delivery

**Scope:** after payment, the gallery shows each paid photo at full size without the watermark, and a zip of all of them, until the gallery closes; each download is a short-lived link; the delivery email gives the close date, the advice to back up and the gallery rules; unpaid photos are never reachable at full size.
**Where:** `web`, `jobs`, `server`, `infra`.

### F-21 — Gallery closing, restoring and retention

**Scope:** a daily job closes galleries 60 days after publishing (the gallery page then explains how to ask for restoring, the fee and that it is not guaranteed); a closed gallery whose photos are still stored reopens for 14 days when the client pays the restoring fee through Stripe (payment kind `restoring`, on the verified webhook; architecture decision 16); the job deletes the originals, previews and zips when the storage period ends (idea decision 15); the records and the signed releases stay; the admin area shows each session's close and deletion dates.
**Where:** `jobs`, `web`, `server`, `core`.

### F-22 — Reviews

**Scope:** after delivery the client gets an invitation link to leave a review; only invited clients can submit (idea decision 31); the review form (name as shown, rating and text, disclosure of any discount or gift and of a connection to the business, confirmation of being 18 or older, spam protection); the photographer publishes every review without editing, or removes one only for a reason allowed by the review policy (spam, abuse, threats, private information, unrelated), with the reason recorded; the public reviews page shows published reviews with their disclosures, and an empty state with no sample reviews; the review policy page (F-06) is linked. Decisions in `architecture.md` decision 49: the invitation goes out from the paid path, the link works while the gallery is open, no new secret.
**Where:** `web`, `server`, `core`.

### F-23 — Admin dashboard

**Scope:** one page with bookings by state, upcoming sessions, missing signatures, galleries due for delivery (7-day and holiday due dates), galleries waiting for selection or payment, payments received and refunds, referral shares owed, reviews waiting, and galleries closing or photos being deleted in the next 30 days.
**Where:** `web` (admin), `server`.

### F-31 — Portfolio filters managed in the admin area

**Scope:** the photographer adds, renames (English and Spanish), reorders and removes portfolio filters without a deploy; the four launch filters (Dogs, Pets with People, Holiday, Gotcha Day, F-10 decision D4) are the initial data; the photo forms and the public filter links read the list from the database; a filter still used by a photo cannot be removed. Replaces the fixed filter list of F-10 (owner, 2026-12-07); recorded in `architecture.md` decision 36.
**Where:** `web` (admin and public), `server`, `core`.

### F-32 — Production deployment

**Scope:** the one environment, `prod` (`architecture.md` decisions 25 and 37): the base deployment into `wcs-rg-prod` and its secrets, the GitHub identity and variables (done by hand on 2026-12-10, after the first deployment as `dev` was deleted and redone), the first push that creates the `web` app, the seed of the launch content and photos, the custom domain `wildcaninestudios.com` with `www` and managed certificates, the email domain verified and linked, the Google sign-in client for the admin area, and the manual checks that F-03, F-07, F-08 and F-10 deferred until Azure existed (the checklist is `spec/specifications/F-32-production-deployment/checklist.md`), and, since F-14 to F-23 and F-34 were built after the base deployment, the real values of the Stripe (test mode), email, gallery and Google secrets, the Stripe webhook on the studio's domain, the seed run again for the new texts, and one test booking from request to delivery on the live site (owner, 2026-12-19). An open question: whether promotion should become automatic later (F-32 D3).
**Where:** `infra`.

### F-33 — One container per entity

**Scope:** the documents of the shared `catalog` container move into their own containers, and the `content` container keeps only the editable texts: `services` (the service documents), `bookings` (booking requests and bookings), `referrers` (referrers, with their shares and payouts), `settings` (the pricing settings, the studio settings and other site settings), `holidays` (the holiday dates and their slots); `content` keeps the page texts, policies and email templates, and `portfolio` is unchanged. The Bicep templates and their tests, the container list and the Cosmos factory, the seed, the repositories and their contract tests, `architecture.md` (§3, §4, a new decision) and the runbook follow. No data is migrated: nothing is deployed and the Cosmos DB emulator holds only test data. Done before the first deployment (F-32), so production starts with the final layout. Owner request while verifying F-14, 2026-12-10.
**Where:** `infra`, `server`, `core`.

### F-34 — Admin Sessions

**Scope:** the Sessions section of the admin area (`/admin/sessions`, today a "not available yet" page) becomes a calendar of the scheduled sessions. A session is a booking that is approved and whose deposit is paid (owner, 2026-12-18); on-location only, as there is no studio yet (F-24). Each session on the calendar shows the date and time, the client and pet names and the service, and opens the booking's Photos page (`/admin/bookings/<id>/photos`). On the booking detail page the Photos link becomes a button. The dashboard's Sessions links (F-23) open this page.
**Where:** `web` (admin), `server`, `core`.

## 4. Order

F-01 and F-02 can run in parallel (F-02 is design only). Features with screens (F-05 onwards) follow the approved F-02 prototype. Then F-03 and F-04, then the site (F-05, F-06), then the content in the database (F-07), then the admin base and email (F-08, F-09). F-10 and F-11 can go in any order, then F-12 and F-13. F-14 to F-21 follow the client's path and must go in order. F-22 and F-23 come last.
