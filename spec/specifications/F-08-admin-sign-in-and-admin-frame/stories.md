# User Stories — Admin sign-in and admin frame (F-08)

Feature entry: `spec/documents/features.md` → F-08
Requirements owned by this feature: the F-08 scope items listed in **Requirement Coverage**; `architecture.md` §4 "Google sign-in" and §5 "Admin sign-in" (decided here); F-07 D4 (the admin change routes).

Decisions from Specify (owner, 2026-12-06):

- **D1 — Google sign-in, allow-list of one, from the environment.** The photographer signs in with the studio's Google account, a personal Gmail account, through Auth.js (NextAuth) with the Google provider (the "proposal" of `architecture.md` §5 becomes the decision; Container Apps built-in authentication is not used). The one allowed address is `ADMIN_EMAIL`, read from the environment (`.env.local` locally, a Container App setting in Azure), not from the database, so an edit in the Content section can never change who may sign in. A sign-in is accepted only when Google reports the address as verified and it equals `ADMIN_EMAIL` (compared without regard to case). Google's OAuth client is created in the Google Cloud Console (no Azure needed), with its consent screen "External" in "Testing" mode and the studio account as its test user, so sign-in runs locally (`http://localhost:3000`) before any Azure resource exists. F-03's Verify being blocked on Azure is overridden by the owner for this feature.
- **D2 — Nine sections, two built.** The navigation shows all nine sections (Dashboard, Requests, Sessions, Holiday dates, Portfolio, Services, Referrals, Reviews, Content). F-08 builds Dashboard and Content; each of the other seven opens a short "not available yet" page until its feature replaces it.
- **D3 — The admin area is in English only.** The admin area is at `/admin` (no language prefix, no language switch). Its labels come from a separate message file, `source/apps/web/messages/admin.en.json`, through `next-intl`, and are not in `en.json` and `es.json`; the rule "both message files have the same keys" applies to the public site's files. The content the admin area edits is always in both languages. Recorded in `.claude/rules/ui-styling.md` and `architecture.md` §5.
- **D4 — Dashboard: a welcome and shortcuts.** The dashboard greets the owner by first name and links to each section; later features add their own summary cards.
- **D5 — A new policy draft starts as a copy; the legal review is chosen at publish.** "New draft" copies the title and body (both languages) of the current published version and suggests the next version number (`v0.1` → `v0.2`). At publish the photographer chooses "Reviewed by the attorney" (`reviewed`) or "Still under legal review" (`pending`, the default), with a confirmation step.
- **D6 — A draft can be discarded.** "Discard draft" deletes a draft after a confirmation step. Published and retired versions can never be deleted.
- **D7 — Markdown text areas with a preview.** Page texts and policy bodies are edited in plain Markdown text areas, one per language, each with a "Preview" that renders the text as the public page does. No rich-text editor.
- **D8 — Sessions last 30 days from the last visit.** The sign-in session lasts 30 days and is extended by each visit to the admin area; signing out ends it at once.

## Out of Scope

- Any admin section other than Dashboard and Content: Requests and Sessions (F-14 onwards), Holiday dates (F-12), Portfolio (F-10), Services and prices (F-11), Referrals (F-13), Reviews (F-21). Each replaces its "not available yet" page.
- The `saveService` error path deferred from F-07 T012 (F-11, which edits services).
- A Spanish admin interface (D3).
- More than one admin, roles other than admin, and editing the allow-list in the admin area (D1).
- Sign-in with any provider other than Google, passwords, or two-factor settings of the site's own (the Google account's own two-step verification applies).
- Concurrency control between two open editors: the last save wins (one photographer).
- Editing a published or retired policy version, and deleting either (F-07 D2).
- Dashboard summary cards for requests, sessions and orders (their features).
- Email notifications of a sign-in (F-09 onwards, if wanted).
- Publishing the Google consent screen out of "Testing" mode (not needed for one listed test user).

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-08 AC-003`).

### US-001: The photographer signs in with the studio's Google account

**As a** photographer
**I want to** sign in to the admin area with the studio's Google account
**So that** only I can change the site

**Requirements:** F-08 sign-in; D1

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: The sign-in page `/admin/sign-in` shows the studio's name, a heading and one "Sign in with Google" button, which starts the Google sign-in of Auth.js; it shows no form for an email or password. A signed-in admin who opens it is sent to the dashboard (`/admin`).
- [ ] AC-002 `[auto]`: The decision whether a Google profile may sign in is a pure function in `core`, given the profile's email, its "email verified" flag and the allowed address: it accepts only a verified email equal to the allowed address, ignoring case and surrounding spaces, and refuses an unverified email, a different email, a missing email and an empty or missing allowed address (table-driven, each refusal with its own reason code).
- [ ] AC-003 `[auto]`: A refused Google sign-in creates no session and lands on the sign-in page with the message "This Google account can't sign in to the admin area." and the sign-in button again; the page never shows the allowed address or the address that was refused. A failed or cancelled Google sign-in lands on the same page with "Sign-in didn't finish. Please try again."
- [ ] AC-004 `[auto]`: After a successful sign-in the photographer arrives at the page they first asked for (an `/admin/…` path), or the dashboard when there was none; a "return to" value that is not a path under `/admin` (another site, `//host`, a public page) is ignored and the dashboard is used.
- [ ] AC-005 `[auto]`: With `ADMIN_EMAIL`, `AUTH_SECRET`, `AUTH_GOOGLE_ID` or `AUTH_GOOGLE_SECRET` missing, every admin page answers with the admin error page ("Sign-in isn't set up.") and every admin API route with 503 and a JSON error code, nobody can sign in, and the log line names the missing variable, never a value; the public site keeps working.
- [ ] AC-006 `[auto]`: Neither a sign-in, a refusal nor any admin request writes to the log the email address, the Google profile, a token, a cookie or a secret; a refusal is logged with its reason code only (checked with a capturing logger).
- [ ] AC-007 `[device]`: Locally (`npm run dev`, `.env.local` filled as the runbook says), signing in with the studio's Google account reaches the dashboard, and signing in with another Google account shows the AC-003 refusal message.

### US-002: Admin pages and the admin API are refused without the admin role

**As a** photographer
**I want** every admin page and admin route to be closed to anyone who is not signed in as me
**So that** nobody else can see or change the site's content

**Requirements:** F-08 every admin page and admin API refused without the role

#### Acceptance Criteria

- [ ] AC-008 `[auto]`: Every page under `/admin` except `/admin/sign-in` sends a visitor with no admin session to `/admin/sign-in`, keeping the asked-for path as the "return to" value; the page's content is not rendered (checked for each admin page, including the seven "not available yet" pages).
- [ ] AC-009 `[auto]`: Every route under `/api/admin/` answers a request with no admin session with 401 and a JSON error code (`unauthenticated`), and changes nothing; the check runs in the route itself (in each handler, through one shared guard), not only in the proxy, and a test lists every route file under `app/api/admin/` and fails when one does not use the guard.
- [ ] AC-010 `[auto]`: A session whose email is not `ADMIN_EMAIL` (for example after `ADMIN_EMAIL` changed) counts as no admin session: pages send it to the sign-in page and routes answer 401.
- [ ] AC-011 `[auto]`: Every admin route that changes something (`POST`, `PUT`, `DELETE`) answers 403 with `forbidden_origin` when the request's `Origin` header is missing or is not the site's own origin, and changes nothing; the session cookie is `HttpOnly`, `SameSite=Lax`, and `Secure` when the site runs on `https`.
- [ ] AC-012 `[auto]`: Admin pages and admin API responses send `Cache-Control: no-store` and are never cached by the site; admin pages carry `noindex, nofollow`; `robots.txt` disallows `/admin` and `/api/admin`, and the sitemap lists no admin URL.
- [ ] AC-013 `[auto]`: The language proxy of F-05 leaves `/admin` and every path under it alone (no language prefix, no redirect to `/es/admin`), and `/es/admin` answers 404.

### US-003: Session and sign-out

**As a** photographer
**I want to** stay signed in on my own phone and sign out when I choose
**So that** I don't sign in every visit, and a device I leave is safe after signing out

**Requirements:** F-08 sign-out; D8

#### Acceptance Criteria

- [ ] AC-014 `[auto]`: The session lasts 30 days and each admin request made after a day or more of its life restarts the 30 days (Auth.js `maxAge` and `updateAge`, tested with a fixed clock); a session older than 30 days since its last renewal counts as no session.
- [ ] AC-015 `[auto]`: "Sign out", in the admin frame on every admin page, ends the session (the cookie is cleared) and shows the sign-in page with "You're signed out."; after it, admin pages send the visitor to sign in and admin routes answer 401.

### US-004: The admin frame and its navigation

**As a** photographer
**I want** one admin layout with a navigation to every section
**So that** I find each task in the same place, on my phone and on a computer

**Requirements:** F-08 admin layout and navigation; D2; D3

#### Acceptance Criteria

- [ ] AC-016 `[auto]`: Every signed-in admin page has the admin frame: the studio's mark and "Admin", the navigation with the nine sections in this order — Dashboard, Requests, Sessions, Holiday dates, Portfolio, Services, Referrals, Reviews, Content — the signed-in Google name (not the email) and "Sign out", and a link "View site" to the public home page. The current section is marked with `aria-current="page"`.
- [ ] AC-017 `[auto]`: Below 1024 px the navigation is behind a "Menu" button (`aria-expanded`, `aria-controls`) that opens and closes it, closes on Escape and on choosing a link; from 1024 px it is always shown. Every control is reachable with the keyboard, in reading order, with the visible focus outline of the brand.
- [ ] AC-018 `[auto]`: Each of the seven sections not built yet (Requests, Sessions, Holiday dates, Portfolio, Services, Referrals, Reviews) has its page at `/admin/<section>` showing the section's name as its heading and "This section isn't available yet." with a link back to the dashboard; its navigation entry works like the others.
- [ ] AC-019 `[auto]`: The navigation sections, their paths and their message keys are defined once (one list in `web`), which the frame, the dashboard shortcuts and the guard test of AC-008 read; adding a section is one entry.
- [ ] AC-020 `[auto]`: Every text of the admin area (labels, headings, buttons, messages, `aria-label`, the document titles) comes from `messages/admin.en.json` through `next-intl`; no text is written in an admin component, and every key used exists (checked by a test like F-05's message checks). The public message files `en.json` and `es.json` hold no admin key.
- [ ] AC-021 `[auto]`: The admin area uses the site's tokens, fonts and CSS Modules (`ui-styling.md`); text and background pairs of its components keep a contrast of at least 4.5:1 checked from the token values.
- [ ] AC-022 `[device]`: On a phone (below 1024 px) and on a computer, the admin frame, the menu and the Content forms are usable: nothing overflows the screen sideways, touch targets are at least 44 × 44 px, and the text areas can be typed in comfortably.

### US-005: The dashboard

**As a** photographer
**I want** a starting page that greets me and takes me to each section
**So that** I know I'm signed in and can go straight to what I need

**Requirements:** F-08 Dashboard; D4

#### Acceptance Criteria

- [ ] AC-023 `[auto]`: `/admin` greets the photographer with the owner's first name from the studio settings ("Hello, Timofey") and shows one shortcut per navigation section (AC-019), each with its name and a one-line description, the eight sections other than the Dashboard in navigation order.
- [ ] AC-024 `[auto]`: When the studio settings cannot be read (`unavailable`, `invalid_document`, `not_found`), the dashboard still shows the shortcuts and a greeting without a name ("Hello"), and logs the document type and error code only.

### US-006: Editing the studio settings

**As a** photographer
**I want to** edit the studio's details in the admin area
**So that** a new phone number or Instagram handle shows on the site without a developer

**Requirements:** F-08 Content: studio settings

#### Acceptance Criteria

- [ ] AC-025 `[auto]`: The Content section (`/admin/content`) lists its three parts — Studio settings, Page texts, Policies — and each is reachable from the navigation's Content entry.
- [ ] AC-026 `[auto]`: `/admin/content/studio` shows a form filled with the current studio settings: studio name, email, owner's first name, site address, phone, Instagram handle, and the service area (town, state, radius in miles, the statement in English and in Spanish), each field with a visible label; the English and Spanish fields are labelled with their language.
- [ ] AC-027 `[auto]`: Saving sends the form to the admin route, which calls `saveStudioSettings` with the current time; on success the page shows "Saved. The site shows the change now." and the form holds the saved values; the public pages show the new values on their next request (F-07 AC-013 revalidation).
- [ ] AC-028 `[auto]`: A value refused by `core` (an email that is not an address, a site address not `https://` or ending in `/`, a radius that is not a positive whole number, an Instagram handle with `@` or spaces, an empty required field) is shown next to its field as a message from the admin message file (one per error code), the field gets `aria-invalid="true"` and `aria-describedby` pointing at the message, focus moves to the first wrong field, the typed values stay in the form, and nothing is saved.
- [ ] AC-029 `[auto]`: When the save fails with `unavailable`, the form shows "Couldn't save. Please try again." above the save button, keeps the typed values, and nothing is shown as saved. While a save is in progress the save button is disabled and says "Saving…".

### US-007: Editing the page texts

**As a** photographer
**I want to** edit the written texts of the site's pages in English and Spanish
**So that** I can change what the site says without a developer

**Requirements:** F-08 Content: page texts; D7

#### Acceptance Criteria

- [ ] AC-030 `[auto]`: `/admin/content/pages` lists the six page texts (Home, Services notes, About, FAQ, What to prepare, Contact), each with the date it was last changed, linking to `/admin/content/pages/<id>`; an unknown id answers 404.
- [ ] AC-031 `[auto]`: The page text editor shows two Markdown text areas, English and Spanish, filled with the stored texts, each with "Write" and "Preview" tabs; the preview renders the Markdown with the same renderer and options the public page uses (same headings, links and lists, no raw HTML).
- [ ] AC-032 `[auto]`: Saving calls `savePageText` through the admin route; on success the page shows the AC-027 saved message and the public page of that part shows the new text on its next request; an empty English or Spanish text is refused with its field message (AC-028 behaviour) and nothing is saved; `unavailable` behaves as AC-029.

### US-008: Policy versions: draft, edit, discard, publish

**As a** photographer
**I want to** prepare a new version of a policy and publish it when it is ready
**So that** the site shows the updated policy, while every earlier version stays readable for releases already signed

**Requirements:** F-08 Content: policy versions (create a draft, publish it); D5; D6; D7

#### Acceptance Criteria

- [ ] AC-033 `[auto]`: `/admin/content/policies` lists the eight policies, each with its current published version, its legal review state ("Under legal review" or "Reviewed") and, when it has one, its draft's version; each links to `/admin/content/policies/<id>`, which lists every version of that policy (draft, published, retired) newest first with its status, legal review and dates. An unknown policy id answers 404.
- [ ] AC-034 `[auto]`: "New draft", shown only when the policy has no draft, creates a draft whose English and Spanish title and body are copies of the published version and whose version is the published one with its last number raised by one (`v0.1` → `v0.2`, `v1.9` → `v1.10`, `v2` → `v3`), which the photographer may change before creating; a version not greater than every existing one, or not matching the F-07 version format (`v` followed by numbers separated by dots), is refused with its message (`version_not_greater`, `invalid_version`) and nothing is created.
- [ ] AC-035 `[auto]`: The draft editor shows the version, and the English and Spanish title and Markdown body with "Write" and "Preview" (as AC-031); saving calls `editPolicyDraft`; an empty title or body is refused with its field message; only a draft opens in the editor — a published or retired version opens read-only, with no save, discard or publish control.
- [ ] AC-036 `[auto]`: "Discard draft" asks "Discard draft v0.2? This can't be undone." with "Discard" and "Keep editing"; "Discard" deletes the draft and returns to the policy's version list, "Keep editing" changes nothing. Discarding anything but a draft is refused (`not_a_draft`) by `core`, the repository (both implementations, in the contract suite) and the change function, and revalidates nothing.
- [ ] AC-037 `[auto]`: "Publish…" first saves unsaved edits of the draft (a refused or failed save shows its message as AC-035 and AC-029 and opens no confirmation; amended at UX approval), then asks "Publish v0.2 of <policy>? The site will show it now, and v0.1 will be retired." with the choice "Still under legal review" (selected) or "Reviewed by the attorney", and "Publish" / "Cancel". Publishing calls the change function with the chosen legal review: the draft becomes `published` with that `legalReview` and `publishedAt` set, the previous version `retired` (F-07 AC-003), the policy's page is revalidated, and its legal review banner shows only when the choice was "Still under legal review". "Cancel" changes nothing.
- [ ] AC-050 `[auto]`: In the studio settings form, the page text editor and the policy draft editor, leaving with unsaved edits — through the Back link, a navigation entry, "View site" or "Sign out" — first asks "Leave without saving? Your changes will be lost." with "Leave" and "Stay"; "Stay" keeps the page and the typed values, "Leave" goes on; with no unsaved edits nothing is asked; closing or reloading the tab with unsaved edits triggers the browser's own leave prompt (`beforeunload`). (Added at UX approval.)
- [ ] AC-038 `[auto]`: A refused change (`draft_exists`, `not_a_draft`, `not_found`, `version_not_greater`) shows its message from the admin message file and changes nothing; `unavailable` behaves as AC-029.
- [ ] AC-039 `[device]`: Locally, creating a draft of the Privacy policy, editing its Spanish body, publishing it as "Reviewed by the attorney" and opening `/es/policies/privacy` shows the new text and version with no legal review banner; the previous version is still readable at `/api/policies/privacy/<previous version>`.

### US-009: Admin read and change functions and their routes

**As a** developer
**I want** the admin screens to read and change content through `server`'s functions and thin admin routes
**So that** the three layers of decision 30 hold for the admin area as for the public site

**Requirements:** F-08 Content edits through the F-07 change functions; F-07 D4

#### Acceptance Criteria

- [ ] AC-040 `[auto]`: `server` exports admin read functions: every version of one policy (drafts included), newest first; the eight policies with their published version and draft version; the six page texts with their `updatedAt`. Each returns the data or a typed error (`not_found`, `unavailable`, `invalid_document`), like F-07 AC-011. The public read functions still never return a draft.
- [ ] AC-041 `[auto]`: The publish change function takes the chosen `legalReview` and stores it on the published version; `core`'s publish rule sets it (table-driven: `pending` and `reviewed`, and a value outside these refused with `invalid_legal_review`). A new change function `discardPolicyDraft(policyId, version)` deletes a draft through a new repository method (in-memory and Cosmos DB, the latter with a point delete in the `content` container), applying AC-036's rule.
- [ ] AC-042 `[auto]`: The admin routes under `web/app/api/admin/content/` — studio settings (`GET`, `PUT`), a page text (`GET`, `PUT`), a policy's versions (`GET`, `POST` new draft), a draft (`PUT` edit, `DELETE` discard) and publish (`POST`) — each check the admin role (AC-009), validate the JSON body's shape, call exactly one read or change function with the current time, and pass `web`'s tag revalidator; they contain no rule of their own.
- [ ] AC-043 `[auto]`: The admin routes answer: 200 with the document on success; 400 with the `core` error code and field path for refused input (never the value); 409 with the rule's code for `draft_exists`, `not_a_draft` and `version_not_greater`; 404 for an unknown page, policy or version; 405 for any other method; 503 with a code and no detail for `unavailable` or `invalid_document`; a body that is not JSON or is larger than 256 KB answers 400 or 413 and changes nothing.
- [ ] AC-044 `[auto]`: Admin pages call the read functions directly (never a repository, the SDK or `/api`), and admin client components send changes only to `/api/admin/…` and never import `@wcs/server`; the existing lint rules (F-07 AC-014, AC-018, `no-server-in-client`) pass over the admin files.

### US-010: Configuration and infrastructure for sign-in

**As a** developer
**I want** the sign-in settings and secrets in the environment and Key Vault, with a runbook to create the Google client
**So that** sign-in works locally now and in Azure after the first deployment, with no secret in the repository

**Requirements:** F-08 `infra`; D1

#### Acceptance Criteria

- [ ] AC-045 `[auto]`: `source/apps/web/.env.example` lists `ADMIN_EMAIL`, `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` and `AUTH_URL` with empty values and a comment saying where each comes from (the Google Cloud Console, a generated secret) and that values go only in `.env.local`; no committed file holds a value of them (checked by a test over the repository's text files for the variable names followed by a non-empty value).
- [ ] AC-046 `[auto]`: `infra/modules/web.bicep` gives the `web` container app `ADMIN_EMAIL` and `AUTH_GOOGLE_ID` as settings (parameters, not secrets) and `AUTH_SECRET` and `AUTH_GOOGLE_SECRET` as Key Vault references (`auth-secret`, and a new `auth-google-secret` slot), and `AUTH_URL` from the site's address; the compiled template test (F-03) checks the names, that the two secrets are Key Vault references with no value, and that the earlier settings are unchanged.
- [ ] AC-047 `[auto]`: `infra/README.md` gains a step "Admin sign-in": create the Google Cloud project and OAuth client (Web application), consent screen "External" in "Testing" with the studio account as test user, the redirect URIs (`http://localhost:3000/api/auth/callback/google` for local runs, `https://<domain>/api/auth/callback/google` for the site), where to put the client ID, the client secret and a generated `AUTH_SECRET` (`.env.local`; Key Vault in Azure), and `ADMIN_EMAIL`; the secrets table lists `auth-google-secret` for F-08. A test checks these statements.
- [ ] AC-048 `[device]`: After the first deployment to the develop environment, with the secrets in Key Vault and the site's redirect URI added to the Google client, signing in on the live site with the studio's account reaches the dashboard, and another account is refused.

### US-011: Documentation of the decisions

**As a** developer
**I want** the sign-in decision and the English-only admin area recorded
**So that** later features build their sections the same way

**Requirements:** F-08 decisions D1, D3

#### Acceptance Criteria

- [ ] AC-049 `[auto]`: `architecture.md` §5 "Admin sign-in" states Auth.js with the Google provider and the allow-list in `ADMIN_EMAIL` (no longer a proposal, with Container Apps authentication not used), §4 "Google sign-in" names the OAuth client and the verified-email check, and §6 gains a decision for F-08 D1–D3 and D8; `.claude/rules/ui-styling.md` "Texts" says the admin area's labels come from `messages/admin.en.json` in English only; `CLAUDE.md` Setup names the sign-in variables of `.env.local`. A test checks these statements.

---

## Requirement Coverage

| Requirement | Covered by |
|---|---|
| F-08 sign-in for the photographer only, with the studio's Google account | AC-001, AC-003, AC-004, AC-007, AC-048 |
| F-08 allow-list of one | AC-002, AC-010, AC-045, AC-046 |
| F-08 sign-out | AC-015 |
| F-08 every admin page refused without the role | AC-008, AC-010, AC-012, AC-013 |
| F-08 every admin API refused without the role | AC-009, AC-010, AC-011 |
| F-08 admin layout | AC-016, AC-017, AC-020, AC-021, AC-022 |
| F-08 navigation (Dashboard, Requests, Sessions, Holiday dates, Portfolio, Services, Referrals, Reviews, Content) | AC-016, AC-018, AC-019, AC-023 |
| F-08 Content: studio settings | AC-025, AC-026, AC-027, AC-028, AC-029, AC-050 |
| F-08 Content: page texts | AC-030, AC-031, AC-032 |
| F-08 Content: policy versions (create a draft, publish it) | AC-033, AC-034, AC-035, AC-036, AC-037, AC-038, AC-039, AC-050 |
| F-08 edits through the F-07 change functions | AC-040, AC-041, AC-042, AC-043, AC-044 |
| F-08 in both languages | AC-026, AC-031, AC-034, AC-035, AC-039 |
| F-08 `infra` | AC-046, AC-047, AC-048 |
| F-07 D4 admin change routes | AC-042, AC-043 |
| Privacy: no personal data or secret in logs (`CLAUDE.md`) | AC-005, AC-006, AC-024 |
| D1 Google, allow-list from the environment | AC-002, AC-005, AC-045, AC-046, AC-047, AC-049 |
| D2 nine sections, two built | AC-016, AC-018 |
| D3 English-only admin area | AC-013, AC-020, AC-049 |
| D4 dashboard | AC-023, AC-024 |
| D5 draft copied, legal review at publish | AC-034, AC-037, AC-041 |
| D6 discard a draft | AC-036, AC-041 |
| D7 text areas with preview | AC-031, AC-035 |
| D8 30-day session | AC-014, AC-015 |
