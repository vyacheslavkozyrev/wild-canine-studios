# Progress — Client gallery (F-18)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-14 | Approved by the user: 46 criteria (43 auto, 3 device); decisions D1–D9 |
| UX       | ✅ Complete | 2026-12-14 | Approved by the user: 15 screens; usability review (4 findings fixed), visual review (8 findings fixed); fee line kept on the closed notice; admin closed state left to F-21 |
| Plan     | ✅ Complete | 2026-12-14 | Approved by the user; 19 tasks |
| Build    | ✅ Complete |      | 20 of 20 tasks committed |
| Verify   | ✅ Complete | 2026-12-15 | Every [auto] criterion has a passing named test; AC-034 and AC-046 confirmed by the user, who ran the gallery locally and approved it |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | Record the F-18 decisions in architecture.md, `.env.example` and the setup notes | no findings | 6990 passed |
| T002 | Core: password alphabet, normalisation, visible state, cookie expiry | no findings | 7007 passed |
| T003 | Core: publish rule and the wrong-password limit | 1 suggestion fixed | 7020 passed |
| T004 | Core: gallery document schema | no findings | 7033 passed |
| T005 | Server: gallery repository (in-memory and Cosmos, contract tests) | no findings; 451 lines, size guard overridden by the user for the whole feature (2026-12-14) | 7048 passed |
| T006 | Server: secret hashing, unlock cookie, attempt guard | 1 suggestion fixed | 7075 passed |
| T007 | Server: publish a gallery (hashes, dates, state change, email, rollback) | no findings; size guard overridden | 7093 passed |
| T008 | Server: send link again, change password, resend after failure (derived link token, Amendment) | no findings; size guard overridden | 7113 passed |
| T009 | Server: client open (guard, cookie) and gallery view (ready previews only) | 1 suggestion fixed; size guard overridden | 7136 passed |
| T010 | Server: admin read with the publish rule and the gallery state | 1 suggestion fixed (import cycle removed); size guard overridden | 7142 passed |
| T011 | Server: gallery email texts (en, es), rendering tests, re-save note | no findings; size guard overridden | 7146 passed |
| T012 | Web: admin gallery routes (publish, resend, change password) | 1 warning fixed; size guard overridden | 7160 passed |
| T013 | Web: publish panel and confirmation (screens 01-03) | 1 suggestion fixed; size guard overridden | 7182 passed |
| T014 | Web: published state, one-time password, resend, change password (screens 04-07) | 1 suggestion fixed; size guard overridden; client email not shown after publishing (gallery data has none) | 7194 passed |
| T015 | Web: client open route, unlock cookie, cookie-checked preview route | 1 warning fixed; size guard overridden | 7207 passed |
| T016 | Web: password form, lock, unknown link, closed notice (screens 08-12); unlock cookie on /gallery and /es/gallery | 1 blocker fixed (AC-018 language/cookie path); size guard overridden; closesOn language deferred to T017 | 7232 passed |
| T017 | Web: gallery view, preview grid and viewer (screens 13-15), gallery page text | 2 warnings fixed (read links kept out of the page payload; missing page text no longer crashes); size guard overridden; not browser-checked | 7262 passed |
| T018 | Docs: setup notes, GALLERY_COOKIE_SECRET in Bicep and infra README, manual checklist | 2 warnings fixed; size guard overridden | 7263 passed |
| T019 | Build: layer and docs tests for the gallery code | 1 suggestion fixed (criterion names); size guard overridden | 7272 passed |
| T020 | Web: name AC-028 in the rules-link test (Verify gap) | none needed (test rename) | 7272 passed |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T017 note (from T016 review): `galleryView` formats `closesOn` in the booking language while the page now follows the address language; build the unlocked page's close date from `closesAt` and the page locale (AC-027).

---

## Test Results

_Criteria coverage matrix and manual checklist outcome._

Verify run 2026-12-14: `task-check.sh` PASS, 300 files, 7272 tests passed.

- AC-001 to AC-027, AC-029 to AC-033, AC-035 to AC-045: covered, each named by at least one passing test (`F-18 AC-###`).
- AC-028 `[auto]`: **GAP**. The rules link (`/policies/gallery`) is asserted in `source/apps/web/test/gallery-view.test.tsx` (lines 70-87, the facts-card test), but no test names `F-18 AC-028`. Fix: add the criterion to that test's name (or add a named test), then rerun Verify.
- AC-034 `[device]`, AC-046 `[device]`: confirmed by the user on 2026-12-15 after running the gallery locally. Found and fixed on the way: Publish stayed disabled after a failed photo was removed; the photo grid left gaps (now justified rows).

Verify is complete.

---

## Amendments

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```

### Amendment — 2026-12-14
**Changed**: architecture decision 45 and `GALLERY_COOKIE_SECRET` note (the link token is derived, not random); T007 publishing (token = HMAC-SHA256 of the booking id with `GALLERY_COOKIE_SECRET`, still stored only as a hash); T008 (`resendGalleryLink`, `changeGalleryPassword`, `resendAfterFailure` recompute the token and no longer take it from the caller); T010 and T012 read the link through the same function.
**Reason**: T008 found that the server cannot reproduce the link after publishing (only the hash is stored), yet the reloaded admin page (screen 06) shows the link with Copy and Send link again must email the same link. Decided by the user (option 1, derive the token).
**Impact**: T007 code and tests change inside the T008 commit; rotating `GALLERY_COOKIE_SECRET` invalidates every issued link (stated in the setup note).

### Amendment — 2026-12-14 (Verify)
**Changed**: plan.md (T020 added)
**Reason**: Verify found AC-028 `[auto]` proven by a test that did not carry the criterion in its name (qa.md).
**Impact**: T020 renames the test; no behaviour change.
