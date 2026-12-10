# User Stories — Email service (F-09)

Feature entry: `spec/documents/features.md` → F-09
Requirements owned by this feature: the F-09 scope items listed in **Requirement Coverage**; the `sendEmail` function and the template catalog consumed by F-14, F-15, F-16, F-18, F-20 and F-22.

Decisions from Specify (owner, 2026-12-10):

- **D1 — The full catalog now.** F-09 builds the sender, the shared layout, the template catalog and every message the MVP sends (15, listed in US-001), in English and Spanish where the recipient is a client. The senders (F-14 to F-22) only call `sendEmail` with a message key and its data.
- **D2 — Texts in the database, the catalog in `core`.** Each message's subject and body are a document in Cosmos DB (container `content`, architecture decision 30), seeded once with the launch texts and editable without a deploy. What is fixed in code is the catalog in `core`: for each message its key, its recipient (client or studio), the placeholders it allows and requires, whether it may carry an attachment, and the sample data used by previews. A stored text is checked against the catalog every time it is saved, so a message can never be saved with an unknown or a missing required placeholder.
- **D3 — Markdown body with `{placeholders}`.** The body is Markdown (the same renderer and the same safe subset as the page texts). A placeholder is `{name}`. The server renders the body into one shared HTML layout (the studio name as the logo text, the footer with the studio's email, phone and site address from the studio settings) and a plain-text part. A placeholder value is never read as Markdown or HTML.
- **D4 — Client messages in two languages, studio messages in English.** A message to a client has a subject and a body in English and in Spanish; the language is the booking's or signer's language (`Language`, F-04), and an unknown value falls back to English. A message to the studio (photographer notifications, sent to the studio's email, the same inbox, idea decision 23) is in English only, like the admin area (decision 31).
- **D5 — A result, one retry, no outbox.** `sendEmail` returns `ok` or a typed failure and never throws for a send problem; a transient error of the service (a timeout, a 429 or a 5xx) is retried once; the caller decides what a failure means (a saved booking stays saved). There is no stored outbox and no email job in F-09.
- **D6 — Admin: edit, preview, test send.** Under Content in the admin area: a list of the messages and a page per message with the subject and body in both languages side by side, a preview rendered with the catalog's sample data, and "Send a test to the studio inbox". A save is live at once; there is no draft, no history and no reset (rerunning the seed never overwrites an edit, decision 30 D3). The test goes only to the studio's email, never to a typed address. The admin area is in English only.
- **D7 — The real domain is F-32's.** The code sends through `@azure/communication-email` with the connection string `EMAIL_CONNECTION` (Key Vault in Azure, `.env.local` locally) from the studio's email address, with the reply address the same. Verifying the domain (TXT, SPF, DKIM) and linking it is the runbook step of F-03, done in F-32; the one criterion that needs the real service is `[device]`.

## Out of Scope

- Calling `sendEmail` from a feature: each sender feature does it (F-14 booking, F-15 release, F-16 approval and cancellation, F-18 gallery, F-20 delivery, F-22 reviews).
- Generating the signed PDF of a release (F-15); F-09 only carries an attachment it is given.
- An email queue, an outbox, delivery tracking, bounce handling and unsubscribe links (the messages are transactional and each is sent once by an action).
- Reminders and marketing email; a message not in the list of US-001 is a later addition to the catalog and the seed.
- Rich-text editing, version history, drafts and a reset button for the texts.
- Verifying the email domain and creating the Communication Services resource (F-03 and F-32).
- A Spanish admin interface (F-08 D3).

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-09 AC-003`).

### US-001: The message catalog and the stored texts

**As a** developer
**I want** every message the MVP sends described in `core` and its texts stored in the database
**So that** each sender feature calls one checked function and the photographer can reword a message without a deploy

**Requirements:** F-09 a template for each message the MVP sends; templates in English and Spanish; D1, D2, D4

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: `core` exports the catalog of 15 messages, each with a key, a recipient (`client` or `studio`), its allowed placeholders (each `required` or optional, a `text` or a `link`), whether an attachment is allowed, and sample data for every placeholder. Client messages: `booking-received`, `release-copy` (attachment allowed), `release-signing-request`, `booking-approved` (payment link), `booking-declined`, `booking-confirmed`, `booking-cancelled-by-client`, `booking-cancelled-by-studio`, `gallery-published`, `gallery-access-resent`, `delivery` and `review-invitation`. Studio messages: `new-booking-request`, `booking-confirmed-studio` and `review-submitted`. Keys are unique and the sample data satisfies each message's own rules.
- [ ] AC-002 `[auto]`: `core` exports Zod schemas for an email template document (key, subject and body per language) that reject an unknown key, an empty subject or body, a subject with a line break or longer than 150 characters, a body longer than 20 000 characters, a client message without both languages and a studio message with a Spanish text; each error carries the field path and a code, never the text.
- [ ] AC-003 `[auto]`: `core` exports a placeholder check used on every save: a `{name}` in a subject or body that the message does not allow (`unknown_placeholder`, with the name and the field), a required placeholder missing from the English or from the Spanish body (`missing_placeholder`), a `{` that does not form a placeholder (`malformed_placeholder`), and a placeholder in a subject that is a `link` (`link_in_subject`) are each reported; the studio-wide placeholders `{studioName}`, `{studioEmail}`, `{studioPhone}`, `{ownerFirstName}` and `{siteUrl}` are allowed in every message.
- [ ] AC-004 `[auto]`: An email-template repository (Cosmos DB in `server` in the container `content`, in memory for tests, the same contract tests) lists, reads by key and saves a template; a document that fails its schema reads as `invalid_document`. `server` holds the only code that uses it, through read and change functions (decision 30).
- [ ] AC-005 `[auto]`: The seed script creates the 15 templates with the launch texts, in both languages for the 12 client messages, and only the ones that are missing, never overwriting an edited one; every seeded text passes AC-002 and AC-003 against the catalog (a test fails when a launch text uses a placeholder the catalog lacks); the Spanish texts address the reader as "usted"; no text states a price, a deposit or a period that the catalog does not pass in as a placeholder.
- [ ] AC-006 `[auto]`: The read function `readEmailTemplates` and `readEmailTemplate(key)` return the stored texts in the catalog's order; when the repository cannot be read they answer `unavailable` and never a partial list; a key that is not in the catalog answers `not_found`.

---

### US-002: Rendering a message

**As a** developer
**I want** a stored text and its data turned into the subject, the HTML and the plain text of one email
**So that** every message looks the same and no client-supplied value can break it

**Requirements:** F-09 templates chosen by the client's language; no email content or address in logs; D3, D4

#### Acceptance Criteria

- [ ] AC-007 `[auto]`: The render function takes a message key, a language, the data and the studio settings, and returns `{ subject, html, text }`; every `{placeholder}` of the subject and body is replaced by its value, and the studio-wide placeholders come from the studio settings. A table-driven test covers each of the 15 messages in each of its languages with its sample data.
- [ ] AC-008 `[auto]`: A value is never read as Markdown or HTML: a client name such as `<script>x</script>`, `**bold**`, `[a](https://evil.example)` or `\n\nBcc: x@y.z` appears in the HTML escaped and in the text as typed; in the subject its line breaks are replaced by spaces, so no value can add a header or a link.
- [ ] AC-009 `[auto]`: A `link` value must be an `https` address (or `http://localhost` outside production); any other value (`javascript:`, `data:`, a relative path, an empty string) makes the render refuse with `invalid_data` naming the placeholder, and nothing is sent. Missing required data is `missing_data` naming the placeholder; data the message does not allow is `unknown_data`.
- [ ] AC-010 `[auto]`: The language is the one passed in; a value other than `en` or `es` falls back to English; a studio message is always English whatever language is passed. When the stored Spanish text is missing or empty for a client message, the render refuses with `template_invalid` and does not fall back silently to English text.
- [ ] AC-011 `[auto]`: The HTML is the shared layout (the studio name as the logo text in the brand colours, the body, the footer with the studio's email, phone when set, and site address) with inline styles only, no remote image, no script and no tracking pixel; a body link is rendered as a normal link; the text part has the same content without markup, links written out in full; the document has the `lang` of its language.
- [ ] AC-012 `[auto]`: Markdown in a body is limited to paragraphs, bold, italic, links, lists, headings and line breaks; raw HTML and images in the stored body are escaped, not rendered; a link in the stored body must be `https` or a `mailto:`.

---

### US-003: Sending a message

**As a** developer
**I want** one function that renders and sends a message from the studio's address and tells me whether it worked
**So that** a feature can send an email without knowing about the email service

**Requirements:** F-09 sending through Communication Services Email from the studio's address; attachments; photographer notifications to the same inbox; no email content or address in logs; a fake sender for tests; D5, D7

#### Acceptance Criteria

- [ ] AC-013 `[auto]`: `sendEmail({ key, language, to, data, attachments })` in `server` reads the template, renders it (US-002) and hands it to an email-sender port; for a client message it sends to `to`; for a studio message it ignores any `to` and sends to the studio's email from the studio settings, so a notification can never go to another address. The sender address and the reply address are the studio's email.
- [ ] AC-014 `[auto]`: The port has two implementations behind one contract test: the Communication Services one (`@azure/communication-email`, the connection string from `EMAIL_CONNECTION`, sending through the SDK's poller with the HTML and plain-text parts) and an in-memory fake that records each email (recipient, subject, HTML, text, attachments) for tests; no test calls the real service, the real network or the clock.
- [ ] AC-015 `[auto]`: `sendEmail` returns `{ ok: true }` or `{ ok: false, reason }` with `reason` one of `invalid_data`, `missing_data`, `unknown_data`, `template_unavailable`, `template_invalid`, `not_configured` (no `EMAIL_CONNECTION`), `rejected` (the service refused the address or the message), `unavailable` (the service could not be reached after the retry) or `attachment_not_allowed`; the failure never contains the address, the subject, the body or the data, and `sendEmail` never throws for a send problem.
- [ ] AC-016 `[auto]`: A transient error from the service (a timeout, a 429, a 5xx or a network error) is retried once after a short wait passed in by the caller's clock port, then reported as `unavailable`; a permanent error (a 4xx other than 429) is reported as `rejected` at once without a retry; at most two sends are attempted for one call.
- [ ] AC-017 `[auto]`: An attachment (file name, content type, bytes) is accepted only for a message whose catalog entry allows one (`release-copy`), up to 10 MB in all and only as `application/pdf`; anything else is `attachment_not_allowed` and nothing is sent. A test sends `release-copy` with a small PDF through the fake and finds it on the recorded email.
- [ ] AC-018 `[auto]`: `sendEmail` logs one line for each send with the message key, the language, the outcome and the error kind only; no log line, error message or thrown value of the email code contains an address, a name, a subject, a body, a link, an attachment name or the connection string. A test sends with sample data that has recognisable values and finds none of them in the captured logs on success and on every failure reason.
- [ ] AC-019 `[auto]`: When the email address of a client message is empty or not a valid email address, `sendEmail` answers `invalid_data` without calling the port; an address with a line break or a comma-separated list is invalid, so one call sends to exactly one recipient.
- [ ] AC-020 `[auto]`: A module-boundary test shows the Communication Services SDK is imported only in the sender's file in `server`, and that no `web` client component or `core` file imports it; `core` keeps no I/O, clock or `process.env`.

---

### US-004: Changing a text safely

**As a** photographer
**I want** my edit of an email text to be saved only if it is complete and safe
**So that** a client never receives a message with a broken placeholder

**Requirements:** F-09 templates in English and Spanish; changes validated by `core` (decision 30); D2, D6

#### Acceptance Criteria

- [ ] AC-021 `[auto]`: `saveEmailTemplate(key, input)` validates the input with the schemas and the placeholder check of US-001, writes it through the repository and returns the saved template; a refused change returns each error's field path and code, writes nothing and revalidates nothing; an unknown key is `not_found`.
- [ ] AC-022 `[auto]`: A saved text is used by the next `sendEmail` with no deploy and no restart; the edit changes no email already sent; a read in the same process sees the change at once.
- [ ] AC-023 `[auto]`: `previewEmail(key, input)` renders the given (possibly unsaved) text with the catalog's sample data through the same render function as a send, in both languages, and returns the subjects, HTML and text; it writes nothing and sends nothing; text that fails the placeholder check returns its errors in place of a preview.
- [ ] AC-024 `[auto]`: `sendTestEmail(key)` sends the saved message of that key in English (and in Spanish, as a second email, for a client message) with the sample data and `[Test] ` in front of the subject, to the studio's email only; a studio message goes once; the attachment of `release-copy` is left out; a failure returns the reason of AC-015.
- [ ] AC-025 `[auto]`: The admin routes — save a template, preview, send a test — each only wraps its function: without an admin session they answer 401 and change nothing and send nothing (as the F-08 admin routes); a refused value answers 400 with each error's field path and code; `unavailable` answers 503; a send failure answers 502 with its reason; success answers 200. No route logs a request body.

---

### US-005: Editing the messages in the admin area

**As a** photographer
**I want** to see every email the site sends, read it as the client will, reword it and send myself a test
**So that** the emails sound like me and I know they work

**Requirements:** F-09 templates in English and Spanish, photographer notifications; D2, D6

#### Acceptance Criteria

- [ ] AC-026 `[auto]`: The Content section of the admin area links to "Emails" (`/admin/content/emails`): a list of the 15 messages in the catalog's order, grouped "To clients" and "To the studio", each row with a plain name, when it is sent (from the catalog), the languages it has and a link to its page; all labels come from `admin.en.json`.
- [ ] AC-027 `[auto]`: `/admin/content/emails/<key>` shows the message's name and when it is sent, then for each language a subject field and a Markdown text area side by side (English, Spanish; a studio message has English only), the list of placeholders it allows with a note for the required ones, and "Preview", "Save" and "Send a test to the studio inbox" actions. An unknown key answers 404.
- [ ] AC-028 `[auto]`: Saving shows "Saving…" while it works and "Saved" after; a refused save shows each error beside its field in words (for example "{paymentLink} is not available in this message", "{paymentLink} is required in the Spanish text") and keeps the typed text; leaving the page with unsaved changes asks for confirmation (as the F-11 forms).
- [ ] AC-029 `[auto]`: "Preview" shows the subject and the email as it will look (the layout of AC-011) with the sample data, for each language, without saving; "Send a test" shows "Test sent to the studio inbox" or the failure in words ("The email service is not set up.", "The email service could not be reached. Try again.").
- [ ] AC-030 `[auto]`: When the templates cannot be read (`unavailable`) the list and message pages show "Couldn't load the emails. Please try again." in place of the data and no partial data; the page is reachable only with an admin session (as the other admin pages).
- [ ] AC-031 `[device]`: On a phone-width window and on a desktop window the editor is usable: the two languages stack on a narrow screen, every field has a visible label, the actions can be reached with the keyboard, and the preview is readable (checked with the photographer).

---

### US-006: It works with the real service

**As a** photographer
**I want** the site's emails to arrive from my studio address and not land in spam
**So that** clients see them

**Requirements:** F-09 sending through Communication Services Email from info@wildcaninestudios.com with the domain verified; D7

#### Acceptance Criteria

- [ ] AC-032 `[device]`: With the email domain verified and linked (F-32) and `EMAIL_CONNECTION` set in the deployed `web` app: in the admin area send the test of `booking-received` and `new-booking-request`; a test always goes to the studio inbox, where the first arrives in English and Spanish, not in spam, with `[Test] ` before the subject, from "Wild Canine Studios <info@wildcaninestudios.com>", with the SPF and DKIM of the message shown as passed ("Show original"), the Spanish copy reads correctly, and a reply to it reaches the studio inbox; the second also arrives there. Checked in F-32's checklist (moved there 2026-12-10, as F-03 did with its device criteria); locally the same check needs a real connection string and is optional.

---

## Requirement Coverage

| Requirement | Covered by |
|---|---|
| F-09 sending through Communication Services Email from info@wildcaninestudios.com | AC-013, AC-014, AC-015, AC-016, AC-019, AC-020, AC-032 |
| F-09 the domain verified | AC-032 (the runbook step is F-03's, done in F-32) |
| F-09 templates in English and Spanish, chosen by the client's language | AC-001, AC-002, AC-005, AC-007, AC-010, AC-021, AC-027 |
| F-09 attachments (the signed copy of a release, F-15) | AC-001, AC-017 |
| F-09 a template for each message the MVP sends | AC-001, AC-003, AC-005, AC-006, AC-007, AC-026 |
| F-09 photographer notifications to the same inbox | AC-001, AC-013, AC-024, AC-032 |
| F-09 no email content or address in logs | AC-015, AC-018, AC-025 |
| F-09 a fake sender for tests | AC-014, AC-017 |
| F-09 texts editable without a deploy, validated (decision 30) | AC-002, AC-003, AC-004, AC-006, AC-021, AC-022, AC-025 |
| F-09 rendering: layout, safe values, plain text | AC-007, AC-008, AC-009, AC-011, AC-012 |
| F-09 admin: list, edit, preview, test send | AC-023, AC-024, AC-026, AC-027, AC-028, AC-029, AC-030, AC-031 |
| F-09 lives in `server` and `core`, boundaries kept | AC-004, AC-020 |
