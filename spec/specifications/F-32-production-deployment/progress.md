# Progress — Production deployment (F-32)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Not needed | 2026-12-10 | F-03 research stands (`research.md` of F-03) |
| Specify  | ✅ Complete | 2026-12-19 | Approved by the user: 19 criteria, all `[device]` (US-006 and D6 added 2026-12-19) |
| UX       | ➖ Not needed | 2026-12-10 | Infrastructure only; no screens |
| Plan     | ✅ Complete | 2026-12-19 | Approved by the user; 3 tasks |
| Build    | ✅ Complete |      | 3 of 3 tasks committed |
| Verify   | ⏳ Pending  |      | The manual checklist (`checklist.md`) is the work of this feature |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

**Done by hand on 2026-12-10 (runbook steps 1–4 and GitHub setup 1–3):** `wcs-rg-dev` deleted; `wcs-rg-prod` created; base deployment succeeded; five secrets in the vault (placeholders except `auth-secret`); identity `wcs-id-github-prod` with its federated credential and roles; repository variables set. Still to do: the `ADMIN_EMAIL` secret, the first push (creates `web`), the seed, DNS and custom domains, the email domain, the Google client. The order of the live steps is in the runbook section "Going live" (`infra/README.md`).

---

## Current Task

_None._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |
| T001 | settings audit: web gets EMAIL_CONNECTION, a test checks every variable the code reads against the templates | no findings | 386 files, 8463 passed |
| T002 | checklist Part I: the built features on the live site (AC-013 to AC-019) | no findings | 386 files, 8463 passed |
| T003 | the Going live section of the runbook | no findings | 386 files, 8463 passed |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

---

## Test Results

Verify run 2026-12-19: `task-check.sh` PASS, 386 files, 8463 passed. The settings-audit test (T001, `source/scripts/test/infra-app-settings.test.ts`) passes.

| Criterion | Kind | Coverage |
|---|---|---|
| AC-001 to AC-019 | `[device]` | Manual checklist `checklist.md` (Parts B to I); all Result lines empty |

No `[auto]` criteria, so no automated gaps. Scope in `features.md` F-32 is covered by AC-001 to AC-019. Status: AWAITING CONFIRMATION of the manual checklist.
