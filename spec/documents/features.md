# WildCaNineStudios — Features

Status: draft (2026-12-02), drafted from `idea.md`; needs the owner's review. Every feature is **Not started**. Each feature gets its own specification (stories, screens, plan) when it is started, in the order below. The IDs are the build order: MVP first, then post MVP. A feature marked **Not planned** cannot be run by the commands.

Modules (the "Where" of each feature) are those of `architecture.md` §1: `core`, `server` (adapters), `web` (Next.js: public site, client gallery, admin area and the HTTP API), `jobs` (Azure Functions) and `infra`.

## 1. MVP

| ID | Title | Depends on |
|---|---|---|
| F-01 | Project scaffolding: workspace, TypeScript strict, lint, format, Vitest, `task-check.sh` | — |
| F-02 | Brand identity and clickable prototype: logo, palette, type, watermark, an HTML prototype of the site for the photographer's approval | — |
| F-03 | Azure infrastructure and deployment: Bicep, custom domain, CI/CD | F-01 |
| F-04 | Domain model: packages, prices, totals, booking and order states, retention dates | F-01 |
| F-05 | Site frame and languages: layout, navigation, footer, English and Spanish | F-01, F-02 |
| F-06 | Public pages: home, packages and prices, service area, about, FAQ, contact | F-04, F-05 |
| F-07 | Admin sign-in and admin frame | F-03, F-05 |
| F-08 | Email service: bilingual templates, sending from the studio's domain | F-03, F-04 |
| F-09 | Portfolio: admin management and public galleries by category | F-06, F-07 |
| F-10 | Package and price settings in the admin area | F-04, F-07 |
| F-11 | Booking request: the request form, receipt and photographer notification | F-06, F-08 |
| F-12 | Booking approval and deposit: approve, decline, Stripe deposit, cancellations and refund | F-07, F-11 |
| F-13 | Session upload and watermarked previews | F-03, F-12 |
| F-14 | Client gallery: private link and code, previews, publish and email | F-13 |
| F-15 | Photo selection and final payment: package, upgrade, extras, Stripe balance | F-10, F-14 |
| F-16 | Delivery: secure download links, single photos and zip, delivery email, reissue | F-15 |
| F-17 | Retention: deleting photos one year after delivery or upload | F-16 |
| F-18 | Admin dashboard: bookings, orders and payments at a glance | F-12, F-15 |

## 2. Post MVP

| ID | Title | Depends on |
|---|---|---|
| F-19 | Studio sessions (as well as on location) | F-12 |
| F-20 | Client cancellation and rescheduling from the client's own link | F-12 |
| F-21 | Seasonal mini sessions and an announcement bar | F-06, F-12 |
| F-22 | Prints and products through a print lab, with Illinois sales tax | F-16 |
| F-23 | Gift cards and discount codes | F-15 |
| F-24 | Client testimonials | F-06 |
| F-25 | Reminders by SMS and calendar sync | F-12 |
| F-26 | Client accounts with session and order history | F-16 |
| F-27 | Blog and search engine pages | F-06 |

## 3. Descriptions

### F-01 — Project scaffolding

**Scope:** npm workspaces for `source/apps/web` (Next.js), `source/apps/jobs` (Azure Functions), `source/packages/core` and `source/packages/server`; TypeScript strict settings shared by all; ESLint and Prettier; Vitest in each workspace with one smoke test; `source/scripts/task-check.sh` running type check, lint, format check and tests and failing on any missing step; `.claude/rules/typescript.md`; the setup lines in `CLAUDE.md` and `README.md`.
**Where:** workspace root, all modules.

### F-02 — Brand identity and clickable prototype

**Scope:** the Wild Canine Studios brand, led by the pet focus and the name, in the warm, playful, personal tone of the references (idea decision 22): logo (full and a small mark), colour palette with contrast checked, type scale, the watermark (logo and name, its size, place and opacity on light and dark photos), and a UI reference page (buttons, fields, cards, galleries, notices) for every later screen. The brand is shown in a **clickable HTML prototype** of the site that the owner shows to the photographer for approval: the public pages and the client's path (booking request, gallery with watermarked previews, selection, payment, download), on desktop and phone, with sample content and no real back end. Later features take their look from the approved prototype.
**Deliverable:** static HTML, CSS and a little JavaScript in `spec/design/features/F-02-brand-identity/prototype/`, opened from `index.html` with no build step and no server; no application code under `source/`.
**Where:** design only. Phases: Specify → UX (the prototype is the screens) → Complete; Plan and Build are ➖ Not needed.

### F-03 — Azure infrastructure and deployment

**Scope:** research and choose the database, confirm the Container Apps rates, the idle billing and the cost estimate against the pricing calculator (`architecture.md` §4, §5, decision 9); a Dockerfile for the Next.js standalone output; Bicep for the Container Apps environment and app (web, one replica of 0.25 vCPU and 0.5 GiB, custom domain with a free managed certificate), the Functions app (jobs), Storage (containers private), the database, Communication Services Email, Key Vault and managed identity; the custom domain with HTTPS; GitHub Actions running `task-check.sh` and building and pushing the image and deploying on push to `main`; a staging revision; a budget alert at $50 a month.
**Where:** `infra`.

### F-04 — Domain model

**Scope:** the entities and the state machine of `architecture.md` §3; package and price rules; order totals in cents (package, deposit credited, upgrade, extras, balance); allowed transitions and who may make them; retention dates (delivery + 1 year, upload + 1 year when unpaid); input validation for every request shape (booking request, approval, selection); the service-area statement (30 miles from Buffalo Grove) as data.
**Where:** `core`.

### F-05 — Site frame and languages

**Scope:** the shared layout from the brand (header with logo and navigation, footer with contact and service area), responsive from phone to desktop; English at `/` and Spanish at `/es/` (`next-intl`), a language switch on every page that keeps the current page; English by default (idea decision 21); all texts kept in one place per language; the Spanish texts written by Claude (idea decision 16).
**Where:** `web`.

### F-06 — Public pages

**Scope:** home (hero, portfolio category tiles, packages teaser, one clear "Request a session" action), packages and prices (Mini, Classic, Full gallery, extra photo, deposit and its refund rule, read from the package data), service area (Buffalo Grove and 30 miles), about the photographer, FAQ and "what to prepare for the session", contact (info@wildcaninestudios.com). In both languages.
**Where:** `web`.

### F-07 — Admin sign-in and admin frame

**Scope:** sign-in for the photographer only, with the studio's Google account (allow-list of one), sign-out, every admin page and admin API refused without the role; the admin layout and navigation (Requests, Sessions, Portfolio, Packages, Dashboard).
**Where:** `web`, `infra`.

### F-08 — Email service

**Scope:** sending through Communication Services Email from info@wildcaninestudios.com with the domain verified; templates in English and Spanish, chosen by the client's language; a template for each message the MVP sends (listed by the features that send them); photographer notifications to the same inbox; no email content or address in logs; a fake sender for tests.
**Where:** `server`, `infra`.

### F-09 — Portfolio

**Scope:** admin: categories (name in both languages, cover, order), uploading portfolio images, captions, publish and unpublish, order; public: category tiles and a gallery page per category with web-size images only. Originals are never served.
**Where:** `web`, `server`.

### F-10 — Package and price settings

**Scope:** the photographer edits packages (names and descriptions in both languages, session length, photo count, price, active, order), the deposit amount and the extra photo price; the launch values of idea decision 17 as the initial data; a change never alters a booking or order already priced.
**Where:** `web` (admin), `server`, `core`.

### F-11 — Booking request

**Scope:** the request form (package, one to three preferred dates and times, session address with the service-area note, pet's name and kind, notes, client name, email, phone, language); validation; the request stored as `requested`; a receipt email to the client and a notification to the photographer; spam protection on the form.
**Where:** `web`, `server`, `core`.

### F-12 — Booking approval and deposit

**Scope:** admin list and detail of requests; approve with the agreed time, or decline with an optional message; on approval a Stripe Checkout payment link for the $20 deposit by email; the verified webhook confirms the booking and emails both sides; an unpaid deposit link expires; the photographer records a cancellation by the client (deposit kept) or cancels the booking (deposit refunded through Stripe), each with an email.
**Where:** `web` (admin), `server`, `core`.

### F-13 — Session upload and watermarked previews

**Scope:** the photographer uploads any number of originals of any size to a confirmed session, straight to Blob Storage, with progress and retry; each original gets a web-size preview with the watermark of F-02; the session shows each photo's state (uploading, processing, ready, failed) and allows removing a photo before the gallery is published.
**Where:** `web` (admin), `jobs`, `server`, `infra`.

### F-14 — Client gallery

**Scope:** the photographer publishes the gallery; the client gets an email with the private link and the code; the gallery page asks for the code, then shows previews only, with the package, how many photos to choose and the deletion date; wrong codes are rate-limited; the photographer can send the link again or change the code.
**Where:** `web`, `server`, `core`.

### F-15 — Photo selection and final payment

**Scope:** the client selects photos up to the package count; sees the upgrade and extra photo options with prices; sees the total (package − $20 deposit + extras); pays the balance through Stripe Checkout; the verified webhook marks the order paid; a selection can be changed until payment.
**Where:** `web`, `server`, `core`.

### F-16 — Delivery

**Scope:** after payment, a download page with each paid photo at full size without the watermark, and a zip of all of them; access by an expiring link, emailed to the client with the deletion date; the photographer can issue a new link; unpaid photos are never reachable at full size.
**Where:** `web`, `jobs`, `server`, `infra`.

### F-17 — Retention

**Scope:** a daily job that deletes the originals, previews and zips of sessions one year after delivery, and of unpaid sessions one year after upload; the records stay without photos; the gallery and download pages show that the photos have been deleted; the admin area shows each session's deletion date.
**Where:** `jobs`, `server`, `core`.

### F-18 — Admin dashboard

**Scope:** one page with bookings by state, upcoming sessions, galleries waiting for selection or payment, payments received and refunds, and deletion dates in the next 30 days.
**Where:** `web` (admin), `server`.

## 4. Order

F-01 and F-02 can run in parallel (F-02 is design only). Features with screens (F-05 onwards) follow the approved F-02 prototype. Then F-03 and F-04, then the site (F-05, F-06), then the admin base and email (F-07, F-08). F-09 and F-10 can go in any order. F-11 to F-17 follow the client's path and must go in order. F-18 comes last.
