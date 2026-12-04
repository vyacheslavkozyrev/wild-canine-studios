# Progress — Site frame and languages (F-05)

**Status: ✅ Complete (2026-12-04)**

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-04 | Approved by the user: 36 criteria (28 auto, 8 device); decisions D1–D3 |
| UX       | ✅ Complete | 2026-12-04 | Approved by the user with Claude's recommendations: 10 screens; usability review (4 + 2 findings fixed) and visual review (9 + 5 findings fixed); stories amended (AC-005, 010, 011, 013, 014, 024) |
| Plan     | ✅ Complete | 2026-12-04 | Approved by the user; 12 tasks; font libraries @fontsource-variable/fraunces and /nunito approved |
| Build    | ✅ Complete | 2026-12-04 | 13 of 13 tasks committed |
| Verify   | ✅ Complete | 2026-12-04 | 28 auto criteria pass (59 files, 1810 tests); 9 device criteria passed, confirmed by the user (see checklist.md) |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | Record the F-05 decisions and the ui-styling rule | 0 blockers, 0 warnings, 1 suggestion fixed | 45 files, 1317 passed |
| T002 | Language routing with next-intl | 0 blockers, 1 warning, 1 suggestion fixed | 46 files, 1343 passed |
| T003 | English and Spanish message files with parity tests | 0 blockers, 1 warning, 0 suggestions fixed | 47 files, 1360 passed |
| T004 | Brand tokens, self-hosted fonts and logo files | 0 blockers, 0 warnings, 3 suggestions fixed | 48 files, 1430 passed |
| T005 | Locale layout, page list, metadata and home stub | 0 blockers, 1 warning, 2 suggestions fixed | 50 files, 1461 passed |
| T006 | Stub routes for every page of the frame | 0 blockers, 0 warnings, 2 suggestions fixed | 51 files, 1526 passed |
| T007 | Desktop header with skip link, logo, navigation and booking link | 0 blockers, 0 warnings, 2 suggestions fixed | 52 files, 1596 passed |
| T008 | Language switch that keeps the page | 0 blockers, 1 warning, 0 suggestions fixed | 53 files, 1665 passed |
| T009 | Phone and tablet header and menu | 0 blockers, 1 warning, 1 suggestion fixed | 54 files, 1693 passed |
| T010 | Footer with contact, service area and policy links | 0 blockers, 0 warnings, 1 suggestion fixed | 55 files, 1705 passed |
| T011 | Not-found page in each language, server-rendered | 2 blockers, 1 warning, 2 suggestions fixed | 56 files, 1716 passed |
| T012 | Whole-frame checks for links and texts | 0 blockers, 1 warning, 1 suggestion fixed | 58 files, 1802 passed |
| T013 | Footer at the bottom of short pages | 0 blockers, 0 warnings, 1 suggestion fixed | 59 files, 1810 passed |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T002 `source/apps/web/proxy.ts:19` — the proxy rewrites `/` to `/en`, but the app is not yet under `app/[locale]/`, so the home page answers not found until T005 moves it; not changed because the plan orders the move in T005, and no deployment exists yet (F-03 paused).

---

## Test Results

_Criteria coverage matrix and manual checklist outcome._

### Verify — 2026-12-04 (re-run after T013)

`source/scripts/task-check.sh`: `PASS — tests: 59 files, 1810 passed` (type check, lint, format, tests, build; 0 failed).

| Criterion | Tag | Covering tests (`source/apps/web/`) | Passed | Status |
|---|---|---|---|---|
| AC-001 | auto | `test/header.test.tsx` | 32 | Pass |
| AC-002 | auto | `test/header.test.tsx` | 2 | Pass |
| AC-003 | auto | `test/header.test.tsx` | 32 | Pass |
| AC-004 | auto | `test/header.test.tsx` | 2 | Pass |
| AC-005 | device | checklist | — | Awaiting |
| AC-006 | auto | `test/footer.test.tsx` | 8 | Pass |
| AC-007 | auto | `test/footer.test.tsx` | 2 | Pass |
| AC-008 | auto | `test/footer.test.tsx` | 2 | Pass |
| AC-009 | device | checklist | — | Awaiting |
| AC-037 | device | checklist (layout rules automated: `test/page-layout.test.tsx`, 8 passed) | — | Awaiting |
| AC-010 | auto | `test/menu.test.tsx` | 4 | Pass |
| AC-011 | auto | `test/menu.test.tsx` | 20 | Pass |
| AC-012 | auto | `test/menu.test.tsx` | 2 | Pass |
| AC-013 | device | checklist | — | Awaiting |
| AC-014 | device | checklist | — | Awaiting |
| AC-015 | device | checklist (partly automated: `test/menu.test.tsx`, 2 passed) | — | Awaiting |
| AC-016 | auto | `test/stub-page.test.tsx`, `test/stub-routes.test.tsx` | 7 | Pass |
| AC-017 | auto | `test/routing.test.ts` | 18 | Pass |
| AC-018 | auto | `test/routing.test.ts` | 8 | Pass |
| AC-019 | auto | `test/language-switch.test.tsx` | 2 | Pass |
| AC-020 | auto | `test/language-switch.test.tsx` | 67 | Pass |
| AC-021 | auto | `test/metadata.test.ts` | 4 | Pass |
| AC-022 | auto | `test/not-found.test.tsx`, `test/next-config.test.ts` | 11 | Pass |
| AC-023 | device | checklist | — | Awaiting |
| AC-024 | auto | `test/stub-page.test.tsx`, `test/stub-routes.test.tsx`, `test/metadata.test.ts`, `test/messages.test.ts` | 54 | Pass |
| AC-025 | auto | `test/frame-links.test.tsx` | 48 | Pass |
| AC-026 | auto | `test/stub-page.test.tsx`, `test/stub-routes.test.tsx` | 31 | Pass |
| AC-027 | auto | `test/no-hardcoded-text.test.tsx` | 37 | Pass |
| AC-028 | auto | `test/messages.test.ts` | 13 | Pass |
| AC-029 | auto | `test/no-hardcoded-text.test.tsx` | 1 | Pass |
| AC-030 | auto | `test/messages.test.ts` | 3 | Pass |
| AC-031 | device | checklist | — | Awaiting |
| AC-032 | auto | `test/brand.test.ts` | 47 | Pass |
| AC-033 | auto | `test/brand.test.ts`, `test/header.test.tsx` | 6 | Pass |
| AC-034 | auto | `test/brand.test.ts` | 13 | Pass |
| AC-035 | auto | `test/brand.test.ts` | 6 | Pass |
| AC-036 | device | checklist | — | Awaiting |

Passed counts are the tests whose name carries the criterion, counted once per test (the first run counted AC-032 to AC-035 tests twice where a name repeated the criterion).
Gaps: none. Scope of `features.md` F-05 is fully covered (see **Requirement Coverage** in `stories.md`; AC-037 under the footer item).
Manual checklist: `checklist.md`, 9 entries (AC-005, 009, 013, 014, 015, 023, 031, 036, 037); AC-037 is new; results pending from the user.

---

## Amendments

```
### Amendment — YYYY-MM-DD
**Changed**: [documents updated]
**Reason**: [why]
**Impact**: [tasks or phases that must re-run]
```

### Amendment — 2026-12-04
**Changed**: `stories.md` AC-005, AC-010, AC-011, AC-013, AC-014, AC-024; screens 01–10 in `spec/design/features/F-05-site-frame-and-languages/`
**Reason**: Approved by the owner at the UX review with Claude's recommendations: the full navigation does not fit below 1024 px and AC-013 already expected the menu on a 768 px tablet, so the menu breakpoint moves from 760 px to below 1024 px with a compact header from 1024 to 1279 px; 16 px navigation in both languages; the language switch in the phone header; a tap on the dimmed page closes the menu; the booking stub gives the studio email.
**Impact**: UX screens updated before Plan; no task planned yet.

### Amendment — 2026-12-04 (T004 size)
**Changed**: none; the size guard is waived for T004 only
**Reason**: T004's staged change is 454 lines without the lockfile (limit 400), mostly `test/brand.test.ts`; the user chose to keep it as one task rather than split it
**Impact**: T004 is reviewed and committed as one task; the 400-line guard applies to every other task

### Amendment — 2026-12-04 (size guard waived for the rest of F-05)
**Changed**: none; the 400-line size guard is waived for T005 to T012 of F-05
**Reason**: T005's staged change is 614 lines without the lockfile (about 270 code, 340 tests); the user chose to waive the guard for the rest of the feature rather than split tasks
**Impact**: T005–T012 are reviewed and committed as planned, whatever their size; the guard still applies to other features

### Amendment — 2026-12-04 (T011 not-found page)
**Changed**: `plan.md` T011 files; `architecture.md` §5 Languages
**Reason**: At review, the planned catch-all `app/[locale]/[...rest]/page.tsx` calling `notFound()` answered 404 with an empty `<html id="__next_error__">` document that only script filled (Next.js 16.5 does not server-render a `notFound()` raised during a request), and the root `not-found.tsx` reading the request locale made every page dynamic. The catch-all and the pass-through root layout are removed; `app/global-not-found.tsx` (Next.js `experimental.globalNotFound`) serves every address that matches no route, server-rendered in the request's language, and the locale layout gets `dynamicParams = false`; the pages stay prerendered
**Impact**: T011 only; T012 checks the not-found page through `app/global-not-found.tsx`

### Amendment — 2026-12-04 (footer at the bottom)
**Changed**: `stories.md` AC-037 (new, `[device]`, under US-002) and Requirement Coverage; `plan.md` T013 (new)
**Reason**: At the Verify manual check the user found that on short pages the footer stops mid-window: "footer should stay at the bottom if content is not enough to push it below"
**Impact**: Build reopens for T013; Verify re-runs afterwards with AC-037 added to the manual checklist

### Manual checklist — 2026-12-04
All 9 device criteria (AC-005, AC-009, AC-013, AC-014, AC-015, AC-023, AC-031, AC-036, AC-037) passed, confirmed by the user.
