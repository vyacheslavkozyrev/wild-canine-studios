import { fileURLToPath } from "node:url";

// Vitest reads `@wcs/core` and `@wcs/server` from their source, so the unit
// tests need no build; the packages' `exports` name the compiled `dist` for
// Node.js (architecture.md decision 42, D5).
export const workspaceAlias = [
  {
    find: /^@wcs\/core$/,
    replacement: fileURLToPath(
      new URL("./packages/core/src/index.ts", import.meta.url),
    ),
  },
  {
    find: /^@wcs\/server$/,
    replacement: fileURLToPath(
      new URL("./packages/server/src/index.ts", import.meta.url),
    ),
  },
];
