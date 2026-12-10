# Progress — Production deployment (F-32)

## Phase Status

| Phase    | Status     | Date | Notes |
| -------- | ---------- | ---- | ----- |
| Research | ➖ Not needed | 2026-12-10 | F-03 research stands (`research.md` of F-03) |
| Specify  | 🔄 In Progress | 2026-12-10 | `stories.md` drafted: 12 criteria, all `[device]`; waits for the owner's approval |
| UX       | ➖ Not needed | 2026-12-10 | Infrastructure only; no screens |
| Plan     | ⏳ Pending  |      | Approved by the user before any code is written |
| Build    | ⏳ Pending  |      | Runbook amendments only, if a step proves wrong |
| Verify   | ⏳ Pending  |      | The manual checklist (`checklist.md`) is the work of this feature |

Status values: ⏳ Pending · 🔄 In Progress · ✅ Complete · ➖ Optional / not needed · ⛔ Blocked

**Done by hand on 2026-12-10 (runbook steps 1–4 and GitHub setup 1–3):** `wcs-rg-dev` deleted; `wcs-rg-prod` created; base deployment succeeded; five secrets in the vault (placeholders except `auth-secret`); identity `wcs-id-github-prod` with its federated credential and roles; repository variables set. Still to do: the `ADMIN_EMAIL` secret, the first push (creates `web`), the seed, DNS and custom domains, the email domain, the Google client.

---

## Current Task

_None. While a task is in flight, this holds its ID and the step reached: `implemented`, `reviewed` or `tested`. Cleared in the commit that completes the task._

---

## Task Log

| Task | Summary | Review | Tests |
| ---- | ------- | ------ | ----- |

---

## Deferred Findings

_Review suggestions intentionally not applied, with the reason._

---

## Test Results

_Criteria coverage matrix and manual checklist outcome._
