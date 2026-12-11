# User Stories — Session rules and photo release (F-15)

Feature entry: `spec/documents/features.md` → F-15
Requirements owned by this feature: the F-15 scope items (see Requirement Coverage)

## Decisions (Specify, 2026-12-10)

- **D1 Signed copies by a job:** storing a signed release puts a message on a queue; a job in `jobs` renders the signed form (the exact text, the choices, name, date and text versions) as a PDF with `pdf-lib` into the `agreements` container and emails it to the signer (`release-copy`, in the booking's language). The job is idempotent and retried by the queue; a failure never loses the signature. The queue, the Functions entry and the job are built in this feature; locally they run against Azurite. Without a queue configured the app still runs: the release is stored and its copy shows as pending in the admin area, which can resend it.
- **D2 Signing link:** each other adult named in the request gets a random token (stored hashed, never logged) and an emailed link to `/release/<token>` (`/es/release/<token>`, in the booking's language). The link works until the booking is declined or cancelled or its session date has passed, and only once (a signed link shows the thanks page). The photographer can resend it from the booking page (a new token; the old one stops working); the client cannot.
- **D3 Minimal admin pages:** F-15 adds `/admin/bookings` (a plain list) and `/admin/bookings/[id]` (the request, the release status, the choices, the copies, resend and the written-change form). F-16 adds approve, decline, the deposit and the cancellations to the same pages.
- **D4 Limits:** up to 5 children's first names and up to 5 other adults (name and email), each adult email different from the client's and from each other. The client signs as parent or guardian when at least one child is named, otherwise as client (`requiredSigners` of F-04).
- **D5 Texts signed:** the form shows the published session rules and photo release in the page language, and sends the version of each shown; a version no longer published refuses the request ("the texts changed"), and the form reloads them. A release records the release text version and the rules version it was signed under (the `Release` entity gains the rules version; recorded in `architecture.md` §3).
- **D6 The release is required:** the booking request of F-14 is refused without the rules acceptance, a release choice and a signature. A booking, its client release and the signature requests are stored in one operation as far as the data layer allows (documents of different types sit in different partitions): a failure after the booking was stored removes what was stored and frees a held slot, so nothing partial remains. Releases and signature requests are documents of the `bookings` container (types `release` and `signatureRequest`).
- **D7 Written changes:** the photographer records a change received in writing as a dated entry on the release (new choice, partner sharing, the date received, which is not in the future). The signed release and its PDF are never edited; the page shows the choice in force and the history. A change applies to future use only.
- **D8 Signed copies are kept:** nothing in this feature deletes a release or its PDF; the retention job (a later feature) keeps them after the photos go (idea decision 32).

## Out of Scope

- Approving or declining, the deposit, cancellations (F-16); blocking the approval until the client's release exists is F-16's, which reads the release status this feature provides.
- A client signing later, or changing their own choice online: a change is a written request recorded by the photographer (D7).
- The client resending a link to an adult (D2); a reminder email for an unsigned release.
- Paid or third-party e-signature; a drawn signature; a certificate of authenticity.
- The text of the policies and their legal review (F-07 stores the versions; the attorney reviews them before launch).
- Editing the policy texts (F-08 content screens) and the gallery rules (F-18).

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-15 AC-003`).

### US-001: Read and accept the session rules

**As a** client
**I want to** read the session rules and accept them in the booking form
**So that** I know what is expected of me and my pet

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: the booking form at `/book` and `/es/book` has a "Session rules and photo release" section after the contact details, with every label, hint and error from the message files (the two files with the same keys).
- [ ] AC-002 `[auto]`: the section shows the published session rules in the page language with a link to the booking policies and the liability text; a read failure of the policy versions shows an error with a retry and no submit.
- [ ] AC-003 `[auto]`: the rules checkbox is never preticked; a request without it is refused with `rules_not_accepted` on its field.
- [ ] AC-004 `[auto]`: the request carries the version of the rules shown; a version that is no longer published refuses the request with `text_changed`, and the form reloads the texts and keeps what was typed.

### US-002: Choose how the photos may be used

**As a** client
**I want to** pick one of the four release choices and, if I wish, partner sharing
**So that** I decide how my photos are used

#### Acceptance Criteria

- [ ] AC-005 `[auto]`: the form lists the four choices (Private, Pet only, Portfolio only, Full promotion) with the plain description of each from the release text, and none is selected when the form opens; a request without a choice or with an unknown one is refused with `release_choice_required`.
- [ ] AC-006 `[auto]`: the optional partner or shelter sharing checkbox is not ticked at the start; ticking it shows a name field that is required (1 to 200 characters); a name without the tick is refused with `partner_name_not_allowed`.
- [ ] AC-007 `[auto]`: the full release text (the "Always" list included) can be opened from the section in the page language, and its version is shown.
- [ ] AC-008 `[auto]`: the choice, the partner name and the signature fields keep their typed value after a validation error, and the first error receives focus and is read out to a screen reader.

### US-003: Sign as the client or as a parent or guardian

**As a** client
**I want to** sign with my typed name and one consent box
**So that** my release is recorded

#### Acceptance Criteria

- [ ] AC-009 `[auto]`: the signature is a typed full name (2 to 100 characters after trimming) and a consent box (never preticked) that states the signer is 18 or older and has read the rules and the release; a missing name or consent is refused with its error code and field path.
- [ ] AC-010 `[auto]`: the form has an unticked "A child is in the photos" box; ticking it asks for 1 to 5 first names (each 1 to 60 characters) and the signer's role becomes parent or guardian; without the tick, no names are accepted and the role is client.
- [ ] AC-011 `[auto]`: a stored release records the booking, the signer's name and email, the role, the choice, the partner sharing, that the rules were accepted, the time of signing taken from the server's clock, the release text version, the rules version and the name of its signed copy; client-sent times and roles are ignored.
- [ ] AC-012 `[auto]`: the request of F-14 is refused without the section of this feature (rules acceptance, choice, signature); `core` rebuilds who must sign from the request (`requiredSigners`).

### US-004: Name other adults in the photos

**As a** client
**I want to** add the other adults who will be in the photos
**So that** each one can sign their own release

#### Acceptance Criteria

- [ ] AC-013 `[auto]`: the form adds and removes other adults (name 1 to 100 characters and a valid email), up to 5; none is needed; with six, a missing name, a bad email, an email equal to the client's or a repeated email the request is refused with the field's error code.
- [ ] AC-014 `[auto]`: a stored booking records the children's first names and the other adults, and one pending signature request for each adult, with a random token stored only as a hash.
- [ ] AC-015 `[auto]`: each adult gets the email `release-signing-request`, in the booking's language, with the client's name, the first pet's name and the signing link; the link carries the token, and the token, the link and the adult's address are never logged.
- [ ] AC-016 `[auto]`: when an email cannot be sent, the booking and its signature requests are still stored, the visitor still sees the receipt, and the failure is logged without personal data; the admin area shows the adult as missing and can resend.
- [ ] AC-017 `[auto]`: the receipt page and the `booking-received` text say that the other adults were sent a link and that the release must be signed before the session.

### US-005: Another adult signs from the link

**As an** adult named by the client
**I want to** open my link and sign my own release
**So that** I can be in the photos

#### Acceptance Criteria

- [ ] AC-018 `[auto]`: `/release/<token>` and `/es/release/<token>` show the booking's service and session choices (no other personal data of the client beyond the client's first name), the published release text in the booking's language and the four choices, the optional partner sharing, and the name and consent fields; nothing is preselected and the page is not indexed.
- [ ] AC-019 `[auto]`: signing validates like the client's signature (without the rules box), stores a release with the role other adult and the adult's name and email from the request (the typed name is the signature), marks the signature request signed and queues the copy.
- [ ] AC-020 `[auto]`: an unknown token, an already signed one, a token of a declined or cancelled booking, one of a booking whose session date has passed, and one that a resend replaced all show the same "this link no longer works" page, with no detail of which, and store nothing.
- [ ] AC-021 `[auto]`: the page's token check and the signing are rate limited per address (the same guard as the form); the token is never logged and the page sets no cookie.
- [ ] AC-022 `[auto]`: signing twice at once (two tabs) stores one release; the second sees the signed page.
- [ ] AC-023 `[auto]`: after signing the page thanks the adult, shows what they chose and says a copy is on its way; the studio is notified by email of each adult's signature, with no choice or address in the subject.

### US-006: The signed copy

**As a** signer
**I want to** get a dated copy of what I signed
**So that** I have my own record

#### Acceptance Criteria

- [ ] AC-024 `[auto]`: a signed release puts one message on the queue naming the release id only (no personal data); when the queue is not configured the release is stored, the copy shows as pending and nothing fails.
- [ ] AC-025 `[auto]`: the job renders a PDF of the signed form from the stored release (the exact text of the versions signed in the signer's language, the choices, partner name, signer, role, date and the two versions) and writes it to the `agreements` container under the release's blob name; the same release always gives the same name, so a retry overwrites and never duplicates.
- [ ] AC-026 `[auto]`: the job emails the PDF to the signer with `release-copy` in the booking's language, then marks the copy sent on the release; a retry of a copy already sent sends nothing again.
- [ ] AC-027 `[auto]`: a failed render, store or send leaves the release stored, is retried by the queue and ends in the poison queue after the limit; no log line carries a name, email, choice or text.
- [ ] AC-028 `[auto]`: the PDF contains the full text with each choice marked, the two optional items marked as chosen or not, and the typed name; its text is extractable in both languages (the accented Spanish characters render).

### US-007: See the releases and the missing signatures

**As the** photographer
**I want to** see each booking's release choices and who has not signed
**So that** I know what I may publish and whom to chase

#### Acceptance Criteria

- [ ] AC-029 `[auto]`: `/admin/bookings` lists the booking requests (newest first) with the client, service, status and a release summary (signed of required, for example "1 of 3"); it is visible only to the signed-in admin, and a request from anyone else is redirected to the sign-in.
- [ ] AC-030 `[auto]`: `/admin/bookings/<id>` shows the request details and, for each required signer (client or parent or guardian, then each other adult), the name, email, signed date or "missing", the choice, the partner sharing, the versions and whether the copy was sent; an unknown id answers not found.
- [ ] AC-031 `[auto]`: the page shows the choice in force (the latest recorded change, else the signed choice) and the history of changes with their dates; a Private choice or a withdrawn partner sharing is shown as such.
- [ ] AC-032 `[auto]`: the admin can open a signed copy: the server issues a short-lived link to the PDF for the signed-in admin only; the link is never in the page source of a visitor and the container is never public.
- [ ] AC-033 `[auto]`: for a missing adult the admin can resend the link; it replaces the token (the old one stops working), sends `release-signing-request` again and refuses for a booking that is declined, cancelled or past its session date; for a signed release with a pending copy the admin can resend the copy.
- [ ] AC-034 `[auto]`: the admin pages and their change functions are written in English from `admin.en.json`, and show no signature, token or email in the page title or the log.

### US-008: Record a change received in writing

**As the** photographer
**I want to** record a change of choice a client asked for by email
**So that** later use follows it

#### Acceptance Criteria

- [ ] AC-035 `[auto]`: on a signed release the admin records a change: the new choice, the partner sharing (with a name when on) and the date received (today or earlier, not before the signing date); the change is validated by `core` and added to the release's history.
- [ ] AC-036 `[auto]`: a change never edits the signed release, its text version or its PDF; the choice in force is read from the latest change by its received date.
- [ ] AC-037 `[auto]`: a change with a future date, a date before the signing, a missing choice or a partner sharing without a name is refused with the field's error code and records nothing; a change on a missing release is refused.
- [ ] AC-038 `[auto]`: the change function is reachable only by the signed-in admin and asks for nothing the client's request does not need; no personal data is logged.

### US-009: Everything stays consistent

**As the** photographer
**I want** no half-saved requests and no leaked secrets
**So that** the records can be trusted

#### Acceptance Criteria

- [ ] AC-039 `[auto]`: when storing the client's release or an adult's signature request fails after the booking was stored, the booking, the stored releases and requests are removed, a held holiday slot is freed, the visitor sees the try-again message and the form keeps its values.
- [ ] AC-040 `[auto]`: the identical-request window of F-14 (10 minutes) returns the same receipt without a second booking, release, signature request, hold, queue message or email; the honeypot stores and sends nothing, as before.
- [ ] AC-041 `[auto]`: no log line, queue message, email subject or error message carries a name, email, signature, choice, child's name, partner name or token; a test with a log spy over the whole flow proves it.
- [ ] AC-042 `[auto]`: the HTTP route refuses unknown fields in the new section and a body over 32 KiB, as before; the release choices and role sent by the client are checked by `core`, never trusted.

### US-010: On a phone and accessible

**As a** client or adult on a phone
**I want** the section and the signing page to be easy to use
**So that** I can sign from my phone

#### Acceptance Criteria

- [ ] AC-043 `[auto]`: every field of the section and of the signing page has a visible label tied to its input; the choices are a radio group with a legend; the consent and rules boxes and the partner box have 44 px targets below 1024 px; the new styles use only tokens and the site's breakpoints; the texts come from the message files in both languages.
- [ ] AC-044 `[device]`: on a phone the whole form, with a child and two other adults, is filled and signed in English and in Spanish: the release text is readable, the four choices and the boxes are easy to hit, and nothing is cut off.
- [ ] AC-045 `[device]`: a request sent in a real browser against the emulator and Azurite stores the booking and releases, the adult's email with the link arrives (when email is configured), the link signs, and both signers receive a PDF copy that opens and reads correctly, in English and in Spanish.
- [ ] AC-046 `[device]`: the admin page of that booking shows the signed and missing signers, opens a copy, resends a link, and records a written change that shows in the history.

---

## Requirement Coverage

| Requirement (scope item of F-15) | Covered by |
|---|---|
| Accepting the session rules, linked to the booking policies | AC-001 to AC-004 |
| The release choice (four choices, nothing preselected) | AC-005, AC-008, AC-012 |
| The optional partner or shelter sharing checkbox with the partner's name | AC-006 |
| The signer's role when a child is in the photos (parent or guardian) | AC-010, AC-011 |
| Names and emails of other adults in the photos | AC-013 to AC-017 |
| The electronic signature (typed full name and consent) | AC-009, AC-011 |
| For each other adult, an emailed link to a signing page with the same choices | AC-015, AC-018 to AC-023 |
| A dated copy of each signed form (exact text, choices, name, date, text version) stored as a PDF | AC-011, AC-024, AC-025, AC-028 |
| The copy emailed to the signer | AC-026, AC-027 |
| The admin sees each booking's release choices and which signatures are missing | AC-029 to AC-032 |
| The admin records a change received in writing, with its date, for future use only | AC-035 to AC-038 |
| Signed copies kept after the photos are deleted | D8, AC-032 (the container is never emptied by this feature) |
| Releases required with the request, nothing half-saved, no personal data in logs | AC-012, AC-039 to AC-042 |
| Phone use and accessibility | AC-043 to AC-046 |
