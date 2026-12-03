# Implementation Plan — Project scaffolding (F-01)

Each task is **one implement → review → test → commit cycle** and produces exactly one commit. Rules for tasks:

- **Small:** about 50–200 changed lines, one clear purpose.
- **Green:** the repository builds and all tests pass after the task.
- **Tests travel with the code:** in the same task.
- **Ordered:** a task never depends on a later task.
- **Traceable:** each task names the acceptance criteria it covers.

## Tasks

- [x] T001 [Docs] Record the F-01 toolchain before code depends on it: Node.js 22 LTS as the minimum, the workspace root `source/` and the package names, and the development tools (TypeScript, ESLint with typescript-eslint, `eslint-config-next` and `eslint-plugin-import-x`, Prettier, Vitest, React Testing Library with jsdom and `@vitejs/plugin-react`, `@azure/functions`) — `spec/documents/architecture.md` §5 — covers AC-029 (the §5 part)
- [x] T002 [Build] Workspace root and `@wcs/core`, with a first working `task-check.sh`: `source/package.json` (private, workspaces, `engines`, the scripts `typecheck`, `lint`, `format:check`, `test`, `build`), `source/.npmrc`, `source/.nvmrc`, `source/tsconfig.base.json`, `source/vitest.config.ts` (projects), `source/eslint.config.mjs` (TypeScript rules, no warnings allowed), `source/.prettierrc.json`, `source/.prettierignore`, `source/package-lock.json`; `source/packages/core/` (`package.json`, `tsconfig.json` without DOM or Node types, `src/index.ts`, `vitest.config.ts`); `source/scripts/task-check.sh` running the five steps in order; `.gitignore` — tests `source/packages/core/test/smoke.test.ts` — covers AC-004, AC-008 (config), AC-015 (core), AC-022
- [x] T003 [Build] `@wcs/server` package and the TypeScript configuration tests: `source/packages/server/` (`package.json` depending on `@wcs/core`, `tsconfig.json`, `src/index.ts`, `vitest.config.ts`) — tests `source/packages/server/test/smoke.test.ts`, `source/scripts/test/typescript.test.ts` (base settings extended and not switched off, a type error fails in every workspace, `core` rejects `process`, `window`, `document`, `fetch`, `Buffer`) — covers AC-006, AC-007, AC-008, AC-015 (server)
- [x] T004 [Web] Next.js shell: `source/apps/web/` (`package.json`, `next.config.ts` with standalone output and unoptimised images, `tsconfig.json`, `app/layout.tsx`, `app/page.tsx` with the heading and the coming-soon line, `vitest.config.ts` with jsdom), the Next.js lint rules for `web` in `source/eslint.config.mjs`, `next build` in the `build` script — tests `source/apps/web/test/page.test.tsx` — covers AC-015 (web), AC-016, AC-018, AC-019
- [x] T005 [Jobs] Azure Functions shell: `source/apps/jobs/` (`package.json` with `main` at the compiled entry, `host.json` version 2.0 with the extension bundle, `tsconfig.json` emitting to `dist/`, `src/index.ts` registering no function, `vitest.config.ts`); `local.settings.json` git-ignored — tests `source/apps/jobs/test/smoke.test.ts` — covers AC-015 (jobs), AC-020
- [x] T006 [Build] Workspace and format tests: the four workspaces and their names, one lock file, the dependency direction, the Node engine settings, a test file in every workspace, the git-ignored local files, Prettier failing on an unformatted file and ignoring build output and the lock file — tests `source/scripts/test/workspace.test.ts`, `source/scripts/test/format.test.ts` — covers AC-001, AC-002, AC-003, AC-004, AC-014, AC-017, AC-021
- [x] T007 [Build] Module boundary lint rules: per-workspace import restrictions (`core` imports no workspace, no Node.js built-in and nothing outside its dependencies; `server` never imports `web` or `jobs`; `web` and `jobs` never import each other) and the clock and outside-state restrictions in `core` — `source/eslint.config.mjs` — tests `source/scripts/test/lint-boundaries.test.ts` — covers AC-009, AC-010, AC-011, AC-013
- [x] T008 [Build] Client components never import `server`: a local ESLint rule reporting `@wcs/server` in files starting with `"use client"`, registered for `web` — `source/eslint/no-server-in-client.mjs`, `source/eslint.config.mjs` — tests `source/scripts/test/lint-boundaries.test.ts` — covers AC-012
- [ ] T009 [Build] Harden `task-check.sh`: fails and names a step whose npm script is missing, fails with the `npm ci` hint when `source/node_modules` is missing, names the failed step and stops, works from any directory, prints the test totals as its last line — `source/scripts/task-check.sh` — tests `source/scripts/test/task-check.test.ts` (the script copied to a temporary folder with a stub `npm` on `PATH`) — covers AC-005, AC-022, AC-023, AC-024, AC-025, AC-026
- [ ] T010 [Docs] Rules and setup documentation: `.claude/rules/typescript.md`; `CLAUDE.md` Setup and Rules; `README.md` Getting started; `.claude/rules/qa.md` Where tests live; `spec/documents/architecture.md` §1 test locations — covers AC-027, AC-028, AC-029

## Rationale

- **Libraries first (T001).** `architecture.md` §5 allows only listed libraries and requires a new one to be recorded before code uses it; the F-01 development tools and Node 22 are recorded first.
- **Green from the first code task (T002).** The current `task-check.sh` always fails by design, and every task must leave the checks passing, so T002 makes all five steps real at once with the smallest workspace (`core` alone). Later tasks add workspaces into steps that already run.
- **Layer order.** `core` (T002) → `server` (T003) → `web` (T004) and `jobs` (T005), as in `architecture.md` §1. Dependency declarations follow the same direction.
- **Structure tests after all four workspaces exist (T006).** "Exactly four workspaces" and "a test file in every workspace" can only pass once `web` and `jobs` are there.
- **Boundary rules (T007, T008) once every module exists,** so each forbidden import has a real target. The tests use ESLint's Node API with code given as text and a file path inside the right workspace, so no failing fixture file sits in the repository and lints red.
- **Tooling tests location.** Tests about the repository itself (configuration, lint rules, the check script) live in `source/scripts/test/`, run as an extra Vitest project from `source/vitest.config.ts`. They read files and run local tools only: no network and no clock.
- **`task-check.sh` tests (T009)** run a copy of the script against a temporary folder with a stub `npm` that records the steps and fails on demand, so they never run the real checks recursively.
- **Size guard.** `source/package-lock.json` is generated by npm and is thousands of lines; it is left out of the 400-line size count for every task. Every other file counts.
- **No prerequisites.** F-01 depends on no feature. F-02 is complete; its prototype is not used here (the placeholder page has no brand styling; F-05 builds the site).

## Layer Tags

| Tag | Scope |
|-----|-------|
| `[Build]` | Project setup, manifests, scripts |
| `[Docs]` | Documentation changes required by the feature |

Add layer tags matching the modules in `architecture.md` §1.
