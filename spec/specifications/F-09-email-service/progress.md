# Progress — Email service (F-09)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-10 | Approved by the user: 32 criteria (30 auto, 2 device); decisions D1–D7 |
| UX       | ✅ Complete | 2026-12-10 | Approved by the user: 9 screens; test sends the saved text, reload is the retry |
| Plan     | ✅ Complete | 2026-12-10 | Approved by the user; 18 tasks |
| Build    | ✅ Complete |  | 18 of 18 tasks committed |
| Verify   | ⏳ Pending  |      | Criteria coverage and the manual checklist |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

**Decision (user, 2026-12-10):** the 400-line size guard is waived for every task of this feature. Reviews do not stop on size; a task is still kept to one purpose.

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | Architecture decisions: EmailTemplate document, email SDK and markdown-it in server, decision 38 | 0 findings | 177 files, 5117 passed |
| T002 | Message catalog in core: 15 messages, placeholders, sample data | 0 findings | 178 files, 5136 passed |
| T003 | Template schemas and the placeholder check in core | 1 suggestion fixed | 180 files, 5162 passed |
| T004 | Email data rules, language choice and placeholder substitution in core | 0 findings | 181 files, 5191 passed |
| T005 | Email-template repository: memory and Cosmos DB, contract tests | 0 findings | 181 files, 5203 passed |
| T006 | Launch email texts part 1 (3 studio, 4 client messages) and seeding | 0 findings | 182 files, 5236 passed |
| T007 | Launch email texts part 2 (8 client messages); all 15 seeded | 0 findings | 182 files, 5276 passed |
| T008 | Read and change functions for email templates | 0 findings | 184 files, 5290 passed |
| T009 | Email Markdown subset, HTML layout and plain-text part; markdown-it in server | 1 warning fixed (nested list text) | 186 files, 5319 passed |
| T010 | renderEmail: validated data, token substitution, subject, HTML and text | 1 warning fixed (token collision) | 187 files, 5360 passed |
| T011 | Email sender port, in-memory fake and Communication Services sender; SDK boundary test | 0 findings, 1 suggestion deferred to T012 | 189 files, 5384 passed |
| T012 | sendEmail: typed result, one retry, attachments, address check, logging proof | 2 suggestions fixed | 191 files, 5421 passed |
| T013 | previewEmail and sendTestEmail admin helpers | 1 suggestion fixed | 192 files, 5434 passed |
| T014 | Admin routes: save, preview, test send | 0 findings | 193 files, 5454 passed |
| T015 | Emails row on Content and the Emails list page | 1 suggestion fixed | 194 files, 5462 passed |
| T016 | The email editor: placeholders, two languages, save, refusals in words | 1 suggestion fixed | 195 files, 5494 passed |
| T017 | Preview in a sandboxed iframe and test send in the editor; phone action layout | 1 suggestion fixed | 196 files, 5508 passed |
| T018 | Runbook, setup note and the manual checklist | 3 suggestions fixed | 196 files, 5508 passed (after the fix below) |
| T018 fix | The runbook section-order test expects the new "Email sending" section; T018 was committed while that test failed (the check's exit code was hidden by a pipe), fixed here | — | 196 files, 5508 passed |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._


---

## Test Results

_Criteria coverage matrix and manual checklist outcome._

---

## Amendments

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```
