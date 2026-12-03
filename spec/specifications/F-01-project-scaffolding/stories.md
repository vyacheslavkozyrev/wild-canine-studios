# User Stories — Project scaffolding (F-01)

Feature entry: `spec/documents/features.md` → F-01
Requirements owned by this feature: the F-01 scope items listed in **Requirement Coverage** (S1–S7), and the Specify decisions D1–D4 below.

Decisions from Specify (owner, 2026-12-03):

- **D1** The module boundaries of `architecture.md` §1 are enforced by lint, so `task-check.sh` fails on a violation.
- **D2** `web` and `jobs` are minimal runnable shells: Next.js (App Router) with one placeholder page; Azure Functions (v4 Node programming model) project configuration with no function yet. No languages, styling or real jobs.
- **D3** `task-check.sh` also runs the production build (`next build` for `web`, the TypeScript build for `jobs`, `core` and `server`).
- **D4** Node.js 22 LTS is the minimum (Node 20 has reached end of life; Azure Functions supports 22). The workspace root is `source/` (where `task-check.sh` already runs); packages are named `@wcs/core`, `@wcs/server`, `@wcs/web` and `@wcs/jobs`.

## Out of Scope

- CI/CD, the Docker image of `web`, Azure resources and deployment (F-03).
- Languages (`next-intl`), brand tokens and styling, the real site layout (F-05).
- Any real Azure Function, trigger or binding (F-16 adds the first).
- Domain types and rules in `core` (F-04); adapters in `server` (F-04 onwards).
- Environment variables, Key Vault and secrets handling (F-03, F-08).
- Database tooling and migrations (chosen by the first feature that stores data).
- Git hooks (pre-commit): `task-check.sh` is the single gate.
- Browser end-to-end tests (not in the MVP unless a feature asks).

---

## Stories

Acceptance criteria are tagged by how they are verified:

- `[auto]` — an automated test can prove it.
- `[device]` — needs a person, a real device, drive or network; verified with a checklist.

Every automated test names the feature and criterion it covers (`F-01 AC-003`).

### US-001: One install for the whole workspace

**As a** developer
**I want to** install every module with one command from `source/`
**So that** all modules share one set of dependency versions and one lock file

**Requirements:** S1, D4

#### Acceptance Criteria

- [ ] AC-001 `[auto]`: `source/package.json` is private and declares exactly four npm workspaces: `apps/web`, `apps/jobs`, `packages/core`, `packages/server`, named `@wcs/web`, `@wcs/jobs`, `@wcs/core` and `@wcs/server`.
- [ ] AC-002 `[auto]`: There is exactly one lock file, `source/package-lock.json`; no workspace has its own lock file or `node_modules` committed.
- [ ] AC-003 `[auto]`: The workspace dependencies follow `architecture.md` §1: `@wcs/core` depends on no other workspace; `@wcs/server` depends only on `@wcs/core`; `@wcs/web` and `@wcs/jobs` depend on `@wcs/core` and `@wcs/server` and never on each other.
- [ ] AC-004 `[auto]`: `source/package.json` declares `engines.node` as `>=22`, `source/.npmrc` sets `engine-strict=true`, and `source/.nvmrc` names Node 22.
- [ ] AC-005 `[device]`: On a fresh clone, `cd source && npm ci` installs without errors, and `source/scripts/task-check.sh` then passes on the developer's machine.

---

### US-002: Strict TypeScript everywhere

**As a** developer
**I want** one strict TypeScript configuration shared by every module
**So that** type mistakes are caught the same way in every module

**Requirements:** S2

#### Acceptance Criteria

- [ ] AC-006 `[auto]`: A shared base configuration (`source/tsconfig.base.json`) sets `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `forceConsistentCasingInFileNames` and `isolatedModules`; every workspace's `tsconfig.json` extends it and switches none of these off.
- [ ] AC-007 `[auto]`: A type error in any of the four workspaces makes the type check step exit non-zero.
- [ ] AC-008 `[auto]`: `@wcs/core` compiles without DOM or Node.js types: code in `core` that uses `process`, `window`, `document`, `fetch` or `Buffer` fails the type check.

---

### US-003: Lint, boundaries and format

**As a** developer
**I want** lint and format checks that also enforce the module boundaries
**So that** a forbidden import or an impure `core` is caught before review

**Requirements:** S3, D1

#### Acceptance Criteria

- [ ] AC-009 `[auto]`: One ESLint configuration (flat config in `source/`) covers all four workspaces, with the TypeScript rules everywhere and the Next.js rules in `web`; the lint step fails on any error or warning.
- [ ] AC-010 `[auto]`: Lint fails when code in `core` imports another workspace (`@wcs/server`, `@wcs/web`, `@wcs/jobs`), a Node.js built-in module (`fs`, `node:*` and the like), or a package outside its own dependencies.
- [ ] AC-011 `[auto]`: Lint fails when `server` imports `web` or `jobs`, when `web` imports `jobs`, and when `jobs` imports `web`.
- [ ] AC-012 `[auto]`: Lint fails when a client component in `web` (a file starting with `"use client"`) imports `@wcs/server`; the same import in a server component passes.
- [ ] AC-013 `[auto]`: Lint fails when code in `core` reads the clock or other outside state: `Date.now()`, `new Date()` without arguments, `Math.random()` or `process.env`. `new Date(value)` with an argument passes.
- [ ] AC-014 `[auto]`: Prettier is configured in `source/`; the format check fails on a file that is not formatted, and ignores build output (`.next`, `dist`, `coverage`) and the lock file.

---

### US-004: Tests in every workspace

**As a** developer
**I want** Vitest set up in each workspace with a smoke test
**So that** every later task can add its tests next to its code without setup work

**Requirements:** S4

#### Acceptance Criteria

- [ ] AC-015 `[auto]`: Each of the four workspaces has a Vitest configuration and one passing smoke test named with the feature and criterion; `npm test` in `source/` runs the tests of all four workspaces.
- [ ] AC-016 `[auto]`: The `web` smoke test renders the placeholder home page with React Testing Library and finds the studio name.
- [ ] AC-017 `[auto]`: The test step fails when any test fails, and when a workspace has no test files (no workspace passes with no tests).

---

### US-005: Minimal runnable app shells

**As a** developer
**I want** a Next.js app and an Azure Functions project that already build
**So that** F-03 can deploy them and F-05 and F-16 only add their own work

**Requirements:** S1, D2

#### Acceptance Criteria

- [ ] AC-018 `[auto]`: `@wcs/web` is a Next.js App Router app with standalone output and image optimisation turned off (`architecture.md` decision 9); its one page at `/` shows the heading "Wild Canine Studios" and a line saying the site is coming soon; `next build` succeeds.
- [ ] AC-019 `[device]`: `npm run dev -w @wcs/web` in `source/` serves the placeholder page at `http://localhost:3000`, and it opens in a browser.
- [ ] AC-020 `[auto]`: `@wcs/jobs` has the Azure Functions v4 Node.js project files: `host.json` (version 2.0 with the extension bundle), a `package.json` `main` pointing at the compiled entry, and an entry module that registers no function yet; its TypeScript build writes the compiled entry to `dist/`.
- [ ] AC-021 `[auto]`: Local-only files are git-ignored: `local.settings.json`, `.next/`, `dist/`, `next-env.d.ts` and `*.tsbuildinfo`.

---

### US-006: One check for every task

**As a** developer (and the pipeline's test step)
**I want** `source/scripts/task-check.sh` to run every check in one go
**So that** a task is green only when the whole project type-checks, lints, is formatted, passes its tests and builds

**Requirements:** S5, D3

#### Acceptance Criteria

- [ ] AC-022 `[auto]`: `task-check.sh` runs, in this order, type check, lint, format check, tests and build over the whole workspace, printing a heading for each step, and exits 0 only when all five pass.
- [ ] AC-023 `[auto]`: When a step fails, the script stops, exits non-zero and names the step that failed; later steps do not run.
- [ ] AC-024 `[auto]`: When a step is not configured (its npm script is missing from `source/package.json`), the script fails and names the step, instead of skipping it.
- [ ] AC-025 `[auto]`: When dependencies are not installed (`source/node_modules` is missing), the script fails with a message telling the developer to run `npm ci` in `source/`.
- [ ] AC-026 `[auto]`: The script gives the same result from any current directory, and on success its last line states the test totals (files and tests passed).

---

### US-007: Rules and setup documentation

**As a** developer (or an agent)
**I want** the TypeScript rules and the setup commands written down
**So that** every later task follows the same conventions and anyone can set up the project

**Requirements:** S6, S7

#### Acceptance Criteria

- [ ] AC-027 `[device]`: `.claude/rules/typescript.md` exists and covers: the strict settings are never relaxed; no `any`, `@ts-ignore` or non-null assertion without a stated reason; the module boundaries and where each kind of code goes; money as integer cents computed in `core`; time and randomness passed into `core`, never read there; file and naming conventions; where tests live.
- [ ] AC-028 `[device]`: `CLAUDE.md` **Setup** lists the Node version, the install command, `task-check.sh` and the command to run `web` locally, and its **Rules** section lists `typescript.md`; `README.md` **Getting started** gives the same setup commands.
- [ ] AC-029 `[device]`: The test locations are filled in `.claude/rules/qa.md` (**Where tests live**) and `architecture.md` §1, and `architecture.md` §5 records Node.js 22 LTS as the minimum and every development tool F-01 adds (typescript-eslint, Prettier, Vitest, React Testing Library and their plugins).

---

## Requirement Coverage

| Requirement | Covered by |
|---|---|
| S1 npm workspaces for `web`, `jobs`, `core`, `server` | AC-001, AC-002, AC-003, AC-005, AC-018, AC-020 |
| S2 TypeScript strict settings shared by all | AC-006, AC-007, AC-008 |
| S3 ESLint and Prettier | AC-009, AC-014 |
| S4 Vitest in each workspace with one smoke test | AC-015, AC-016, AC-017 |
| S5 `task-check.sh` running type check, lint, format check and tests, failing on any missing step | AC-022, AC-023, AC-024, AC-025, AC-026 |
| S6 `.claude/rules/typescript.md` | AC-027 |
| S7 Setup lines in `CLAUDE.md` and `README.md` | AC-028, AC-029 |
| D1 Module boundaries enforced by lint | AC-010, AC-011, AC-012, AC-013 |
| D2 Minimal runnable shells | AC-018, AC-019, AC-020, AC-021 |
| D3 Build in `task-check.sh` | AC-022 |
| D4 Node.js 22, workspace root `source/`, package names | AC-001, AC-004, AC-029 |
