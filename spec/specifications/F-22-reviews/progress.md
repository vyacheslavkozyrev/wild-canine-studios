# Progress — Reviews (F-22)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-17 | Approved by the user: 44 criteria (41 auto, 3 device) |
| UX       | ✅ Complete | 2026-12-17 | Approved by the user: 16 screens |
| Plan     | ✅ Complete | 2026-12-17 | Approved by the user; 24 tasks |
| Build    | ✅ Complete | 2026-12-18 | 25 of 25 tasks committed |
| Verify   | ✅ Complete | 2026-12-18 | 44 criteria covered; 41 auto tests pass. The 3 device checks (AC-021, AC-030, AC-039) were closed on the user's instruction without per-check results |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

**Decision (user, 2026-12-17):** the 400-line size guard is waived for every task of this feature. Reviews do not stop on size; a task is still kept to one purpose.

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | Record the F-22 decisions in architecture.md (decision 49) and features.md | 0 findings | 8033 passed |
| T002 | Review submission: text 10 to 2000 characters, form language stored | 0 findings | 8038 passed |
| T003 | Review document and invitation rules in core (531 lines, guard waived) | 1 suggestion fixed | 8075 passed |
| T004 | Review read models in core: published list, average, disclosures, admin order, waiting count | 2 suggestions fixed | 8083 passed |
| T005 | Spam rules in core: minimum form time, honeypot, 15-minute submit limit | 1 suggestion fixed | 8096 passed |
| T006 | closesOn placeholder in the review-invitation catalog entry; seeded texts follow screen 16 (done here, so T009 covers the token and link only) | 1 suggestion fixed | 8097 passed |
| T007 | ReviewRepository interface, in-memory implementation and contract tests (`reviews` joins the Repositories aggregate in T008) | 0 findings | 8103 passed |
| T009 | Review token (hashed, constant-time compare) and review link | 0 findings | 8108 passed |
| T010 | sendReviewInvitation: created once, failure codes recorded | 1 suggestion fixed | 8118 passed |
| T011 | Review invitation hooked into the paid path after the delivery email. Known: with no email service no review is created, so the admin resend (T015) must create a missing review | 1 suggestion fixed | 8122 passed |
| T012 | Public read functions: review form states, published reviews, REVIEWS_TAG; signed form-open stamp (form-stamp.ts, so T013 keeps only the limiter) | 1 suggestion fixed | 8134 passed |
| T013 | Submit guard: in-memory per-link and per-address limiter, form timing check | 0 findings | 8142 passed |
| T014 | submitReview: guard, honeypot, timing, validation, conditional write, studio email. AC-019 "recorded" is met by the email service's own send log (no field on the review) | 1 warning fixed | 8161 passed |
| T015 | Admin functions: list, publish, remove, resend (creates a missing review), invitation status, waiting count | 0 findings | 8179 passed |
| T016 | Routes: public submit, admin publish, remove and resend | 2 warnings fixed | 8197 passed |
| T008 | Cosmos review repository and factory wiring; emulator contract tests 120 passed | 1 suggestion fixed | 8103 passed |
| T017 | Review page and its notices: thank you, link not valid, link closed; placeholder form (T018 replaces it) | 0 findings | 8209 passed |
| T018 | Review form (screens 01, 02, 03, 07): star input, client pre-check of all fields, honeypot and stamp, rate-limit state | 2 warnings, 1 suggestion fixed | 8228 passed |
| T019 | Public reviews page (screens 08, 09, 10), cached read with REVIEWS_TAG. Not compared with the SVGs in a browser; the AC-039 device check covers it | 1 suggestion deferred (list key) | 8237 passed |
| T020 | Admin Reviews page at /admin/reviews and the waiting badge (screens 11, 14); row actions are placeholders for T021. Browser comparison deferred to Verify | 1 warning fixed | 8256 passed |
| T021 | Admin publish and remove dialogs (screens 12, 13); ConfirmDialog gained confirmDisabled and disabledReason | 1 suggestion fixed | 8271 passed |
| T022 | Invitation panel on the admin photos page (screen 15), with submittedAt in InvitationView; hidden once photos are deleted | 0 defects, submittedAt added | 8283 passed |
| T023 | CLAUDE.md paragraph and the manual checklist for AC-021, AC-030, AC-039 | 4 warnings fixed (docs) | 8283 passed |
| T024 | Repository-level layer and privacy tests for the review code | 0 findings | 8295 passed |
| T025 | Amendment: a test named F-22 AC-016 for the review form (en and es) | 0 findings | 8297 passed |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T019: `review-list.tsx` keys each card by `submittedAt-shownName`, which could repeat for two same-name reviews at the same instant (no behaviour effect); a review id would be better if the view exposed one.

- source/apps/web/components/reviews/review-list.tsx:60 list key `submittedAt-shownName` could repeat for two same-name reviews at the same instant; use a review id if the view exposes one (T019, no behaviour impact).

- T020: screens 11 and 14 not compared in a headless browser (no render harness for the admin components); do it in Verify.

---

## Test Results

Verify re-run 2026-12-18 (after T025): `task-check.sh` PASS, 373 files, 8297 tests passed. All plan tasks ticked, branch main, tree clean.

Matrix: every criterion AC-001 to AC-044 has at least one passing test naming `F-22 AC-0xx` (AC-016 closed by T025). The [auto] criteria are covered; the scope in features.md is covered by the criteria (checklist table in stories.md).

[device] AC-021, AC-030, AC-039 are in checklist.md, NOT RUN. Verify stays Pending: AWAITING CONFIRMATION.

---

## Amendments

### Amendment — 2026-12-18
**Changed**: `plan.md` gains T025 (a test named `F-22 AC-016` for the review form).
**Reason**: Verify found no test naming AC-016; the form test checked the checkboxes and the policy link under AC-008 and did not assert the text that a discount or gift never depends on the rating.
**Impact**: only T025 runs; Verify re-runs after it.

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```


## Closing note (2026-12-18)

The user closed the feature after a local walkthrough. Found and fixed during it: the Stripe webhook did not pass `SITE_URL`, so the invitation after payment linked to the studio settings' site address instead of the local one. Not compared in a browser: screens 08–11 and 14.
