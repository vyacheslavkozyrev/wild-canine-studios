# TypeScript Rules

## Compiler settings
- Every workspace extends `source/tsconfig.base.json` (`strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `verbatimModuleSyntax`). Never switch one of these off, in a workspace `tsconfig.json` or in a file.
- `core` has no DOM and no Node.js types (`lib: ["ES2023"]`, `types: []`); keep it that way.

## Escape hatches
- No `any`, `@ts-ignore`, `@ts-expect-error`, non-null assertion (`!`) or `eslint-disable` without a comment on the same or the previous line giving the reason.
- Prefer `unknown` and narrowing; validate outside input in `core` before using it.
- Use `import type` for type-only imports (`verbatimModuleSyntax` requires it).

## Where code goes (`architecture.md` §1)
| Code | Workspace |
|---|---|
| Domain rules, prices, state machines, validation | `source/packages/core/src/` |
| Database, Blob Storage, Stripe, email | `source/packages/server/src/` |
| Pages, client components, route handlers | `source/apps/web/app/` |
| Previews, zips, retention (Azure Functions) | `source/apps/jobs/src/` |

- Dependency direction: `web → server → core`, `jobs → server → core`, `web → core`. `web` and `jobs` never import each other; a `"use client"` file never imports `@wcs/server`.
- `core` imports no other workspace, no Node.js built-in and no package outside its own dependencies.
- Import other workspaces by package name (`@wcs/core`), never by a relative path into their folders.
- These boundaries are lint errors: `source/eslint.config.mjs` (the `boundary()` helper and the `core` purity rules) and the local rule `source/eslint/no-server-in-client.mjs`.

## Money, time and randomness
- Money is integer cents (`number`, never a float of dollars), computed only in `core`. Other workspaces format and pass cents; they never do price arithmetic.
- `core` never reads the clock, randomness or outside state (`Date.now()`, `new Date()`, `Math.random()`, `process.env`, `globalThis`). The caller passes the current time, ids and random values in as arguments.

## Files and names
- File names in kebab-case (`order-total.ts`); React component files may use Next.js names (`page.tsx`, `layout.tsx`).
- ES modules everywhere (`"type": "module"`); named exports, except where Next.js or a tool requires a default export (pages, layouts, config files).
- Types and React components in PascalCase; functions, variables and constants in camelCase.
- Formatting is Prettier's default (`source/.prettierrc.json`); do not hand-format against it.

## Tests
- Tests live in the workspace's `test/` folder, next to its source (`source/packages/core/test/`, `source/apps/web/test/`), named `<subject>.test.ts` or `.test.tsx`.
- Repository-level tests (configuration, lint rules, `task-check.sh`) live in `source/scripts/test/`.
- Details and naming of criteria in `.claude/rules/qa.md`.
