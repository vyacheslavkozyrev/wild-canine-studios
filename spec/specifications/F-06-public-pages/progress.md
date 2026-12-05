# Progress — Public pages (F-06)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Optional |      |       |
| Specify  | ✅ Complete | 2026-12-04 | Approved by the user: 45 criteria (40 auto, 5 device); decisions D1–D8 |
| UX       | ✅ Complete | 2026-12-04 | Approved by the user with Claude's recommendations: 13 screens; usability review (7 findings fixed) and visual review (15 findings fixed); AC-030 amended (tables) |
| Plan     | ✅ Complete | 2026-12-04 | Approved by the user; 18 tasks; library markdown-it approved |
| Build    | ✅ Complete | 2026-12-05 | 18 of 18 tasks committed |
| Verify   | ⏳ Pending  |      | Criteria coverage and the manual checklist |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | Record the F-06 decisions (markdown-it, decision 29) | no findings | 59 files, 1810 passed |
| T002 | Studio settings and the policy front matter schema | 1 warning, 2 suggestions fixed | 61 files, 1840 passed |
| T003 | Read interfaces, mocks and the featured photos | 2 suggestions fixed | 63 files, 1858 passed |
| T004 | Public endpoints for services and featured photos | 1 warning fixed | 65 files, 1880 passed |
| T005 | Content loader and Markdown renderer | 0 blockers, 2 warnings, 1 suggestion fixed; 1 suggestion deferred | 66 files, 1930 passed |
| T006 | Values and prices from the catalog | 0 blockers, 0 warnings, 0 suggestions | 67 files, 1948 passed |
| T007 | Studio settings in the frame | 0 blockers, 0 warnings, 2 suggestions fixed | 68 files, 1966 passed |
| T008 | Titles, descriptions and canonical links | 0 blockers, 0 warnings, 2 suggestions fixed | 68 files, 1992 passed |
| T009 | Home page, part 1 | 0 blockers, 2 warnings, 1 suggestion fixed | 69 files, 2011 passed |
| T010 | Home page, part 2 (Our work, services) | 0 blockers, 1 warning, 1 suggestion fixed | 70 files, 2024 passed |
| T011 | Services and prices page | 0 blockers, 1 warning fixed; 1 finding deferred | 71 files, 2045 passed |
| T012 | About, FAQ and What to prepare | 0 blockers, 3 warnings, 2 suggestions fixed; 1 finding deferred | 72 files, 2079 passed |
| T013 | Contact page | 0 blockers, 0 warnings, 1 suggestion fixed | 73 files, 2097 passed |
| T014 | English policy files | 0 blockers, 2 warnings, 3 suggestions fixed; 2 suggestions deferred | 74 files, 2150 passed |
| T015 | Spanish policy files | 0 blockers, 0 warnings, 3 suggestions fixed | 74 files, 2200 passed |
| T016 | Policy pages and policyVersion | 0 blockers, 2 warnings, 3 suggestions fixed; 1 suggestion deferred | 75 files, 2261 passed |
| T017 | JSON-LD, sitemap and robots | 0 blockers, 0 warnings, 1 suggestion fixed; 1 suggestion deferred | 77 files, 2290 passed |
| T018 | Whole-site checks | 0 blockers, 2 warnings fixed; 1 finding deferred | 81 files, 2479 passed |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

- T005 `source/apps/web/content/render.ts:69` — a render error says "content:" but not which file; `Prose` receives only the body, so naming the file waits for the page tasks that call it (T009–T016) to pass a source name. **Resolved in T016**: `renderMarkdown` and `Prose` take a `file`, and both render errors name it; the policy pages pass theirs (`en/policies/release.md`). The readers of T009–T013 do not carry a file name yet, so their `Prose` calls still say "content".
- T011 `spec/design/features/F-06-public-pages/04-desktop-en-services.svg` (note under the page) — the annotation still gives the accessible name "Book a Gotcha Day session"; the review changed it to "Book this session: Gotcha Day" (WCAG 2.5.3, label in name). The approved screen is left for the user to update.
- T012 `source/apps/web/content/en/prepare.md:7` — the session lengths now come from the catalog through `Intl.ListFormat`, which writes the English list with a serial comma ("20, 45, or 60 minutes") where screens 07 and 08 draw "20, 45 or 60 minutes"; the screens are left for the user to update.
- T014 `CLAUDE.md:10` — the documents list still gives `spec/documents/policies.md` as the place of the policy texts; it now holds the index pointing to `source/apps/web/content/{en,es}/policies/`. Not changed: CLAUDE.md is edited only by the user.
- T014 `spec/design/features/F-02-brand-identity/build-policies.py:1` — the F-02 prototype's builder reads sections 1–8 of `policies.md`, which are gone; re-run now it would build no policies. Not changed: the approved F-02 prototype keeps its built v0.1 texts (`prototype/assets/policies.js`) and is outside F-06's tasks.
- T016 `source/apps/web/content/policies.ts:61` — `policyVersion` reads the policy files from `process.cwd()/content` each call; F-14 calls it when a release is signed, at request time, so the deployed app must ship `content/*/policies/*.md` (output file tracing) or F-14 must take the version at build time. Not changed: how F-14 calls it is F-14's design.
- T017 `source/apps/web/site/structured-data.ts:69` — the area served's `GeoCircle` has its `geoMidpoint` (required for a circle) as a `GeoCoordinates` holding only the town's `address`, with no `latitude`/`longitude`; it is valid schema.org (`address` is a property of `GeoCoordinates`, and Google's LocalBusiness rich result does not check `areaServed`), but a consumer that needs the centre in coordinates gets none. Not changed: the town-centre coordinates are not in `SERVICE_AREA`, the specification or the plan, and must come from a verified source, not be invented; AC-041's device check confirms the validator shows no errors.
- T018 `source/apps/web/test/no-hardcoded-text.test.tsx:252` — the AC-032 rule (a shown text is made of whole message fragments and data, with only spaces and the sources' digits and signs left) still lets through a text written in a component that is a whole source in both languages (`Instagram`, `Studios`, `English`, `Español`, `EN`, `ES`, `v0.1`, the studio email) or holds only digits (a written `20`): every page is checked in English and Spanish, so a language-specific word fails in the other language, but these few shared texts and numbers cannot be told apart from data. Not changed: telling them apart needs each text's origin, which a rendered page does not carry.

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

### Amendment — 2026-12-04
**Changed**: none (T005 kept as one task)
**Reason**: T005's staged diff is 615 changed lines (lock file excluded), over the 400-line size guard; the user decided to keep it as one task instead of splitting it.
**Impact**: T005 is reviewed, tested and committed as one task.

### Amendment — 2026-12-04
**Changed**: none (T009 kept as one task)
**Reason**: T009's staged diff is 927 changed lines, over the 400-line size guard; the user decided to keep it as one task instead of splitting it.
**Impact**: T009 is reviewed, tested and committed as one task.

### Amendment — 2026-12-04
**Changed**: none (T010 and every remaining F-06 task kept whole)
**Reason**: T010's staged diff is 671 changed lines, over the 400-line size guard; the user decided to keep T010 and every remaining F-06 task as one task each, whatever their size.
**Impact**: the size guard does not stop T010–T018; each is reviewed, tested and committed as one task.
