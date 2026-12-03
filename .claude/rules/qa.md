# QA Rules — tests and acceptance criteria

## Tests travel with the code
Every task adds or updates the tests for the code it changes, in the same task. There are no "tests later" tasks.

## Where tests live

| Level | Location |
|---|---|
| Unit | `<workspace>/test/` next to its source (`source/packages/core/test/`, `source/packages/server/test/`, `source/apps/jobs/test/`, `source/apps/web/test/`), one Vitest project per workspace, all run from `source/vitest.config.ts` |
| Integration | same `test/` folders, with fakes for every external service; repository-level tests (configuration, lint rules, `task-check.sh`) in `source/scripts/test/`, the `scripts` Vitest project, type-checked by `source/scripts/tsconfig.json` |
| UI | React components in `source/apps/web/test/` with React Testing Library and jsdom; no end-to-end tests unless a feature asks for them |

## Naming acceptance criteria
- Criterion IDs restart in every feature; every test that proves one carries the feature and criterion, e.g. `F-04 AC-003 rejects a block id that clashes with the catalog`.
- A criterion tagged `[auto]` in `stories.md` needs at least one passing test naming it.
- A criterion tagged `[device]` goes into the feature's manual checklist.

## What to test
- Pure logic with table-driven tests, including edge and negative cases.
- Error paths, not only the happy path.
- No test calls a real external service, the real network or the wall clock. Use fakes and fixed inputs.
- No test depends on another test's state.
