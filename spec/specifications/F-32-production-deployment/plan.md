# Implementation Plan — Production deployment (F-32)

Each task is **one implement → review → test → commit cycle** and produces exactly one commit. Rules for tasks:

- **Small:** about 50–200 changed lines, one clear purpose.
- **Green:** the repository builds and all tests pass after the task.
- **Tests travel with the code:** in the same task.
- **Ordered:** a task never depends on a later task.
- **Traceable:** each task names the acceptance criteria it covers.

## Tasks

- [x] T001 [Build] Settings audit: list every environment variable the `web` and `jobs` code reads (`source/apps/web`, `source/packages/server/src`, `source/apps/jobs/src`) and check each against the app settings of `infra/modules/web.bicep` and `infra/modules/jobs.bicep` and the Key Vault references; fix any variable the live apps would lack, with a test in the `scripts` project that fails when a variable the code reads is missing from the templates (an allow-list holds the local-only ones, such as the `*_CONNECTION` variables and `NODE_ENV`) — `infra/modules/web.bicep`, `infra/modules/jobs.bicep`, `infra/main.bicep`, `source/scripts/test/infra-app-settings.test.ts` — covers AC-013, AC-017, AC-018, AC-019
- [x] T002 [Docs] The checklist: a new Part I "The built features on the live site" with the steps and the expected result of AC-013 to AC-019 (secrets without a command line value, the Stripe webhook and the test deposit, the test email, the seed run again, one test booking from request to delivery, the `jobs` functions and `gallery-lifecycle`), each with an empty Result line — `spec/specifications/F-32-production-deployment/checklist.md` — covers AC-013, AC-014, AC-015, AC-016, AC-017, AC-018, AC-019
- [x] T003 [Docs] The runbook gets one section "Going live" that puts the steps in order for the first push of F-14 to F-23 and F-34 (checks, push, staging revision, secrets, Stripe webhook, seed, test booking, promote, Stripe live mode as the owner's last step), linking to the existing sections; the F-32 `progress.md` note is brought up to date — `infra/README.md`, `spec/specifications/F-32-production-deployment/progress.md` — covers AC-001, AC-006, AC-010, AC-016

## Rationale

The code for F-14 to F-34 never ran in Azure, so the first task checks that the live apps receive every variable the code reads: a missing one would show only as a failure during the manual check, with a Stripe payment or a client email half done. It ends in a test so the audit stays true. The checklist (T002) comes before the runbook section (T003) so the order of live steps in the runbook matches the checks. All three tasks stay under 400 changed lines. The work after Build is the manual checklist, done with the owner one live step at a time; every live action (push, secret, DNS record, Stripe webhook, promote) waits for the owner's word. No application code changes in this feature. AC-002 to AC-005, AC-007 to AC-009, AC-011 and AC-012 need no task: their steps are already in `checklist.md` (Parts B to G, written on 2026-12-10) and are run in Verify.

## Layer Tags

| Tag | Scope |
|-----|-------|
| `[Build]` | Project setup, manifests, scripts |
| `[Docs]` | Documentation changes required by the feature |

Add layer tags matching the modules in `architecture.md` §1.
