import { existsSync } from "node:fs";
import { defineProject } from "vitest/config";
import { workspaceAlias } from "../../vitest.alias.js";

// The emulator run of the contract suites (F-07 AC-010): only through
// `npm run test:cosmos`, never part of `task-check.sh` or the root projects.
// The connection comes from the developer's `apps/web/.env.local`.
const envFile = new URL("../../apps/web/.env.local", import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

export default defineProject({
  resolve: { alias: workspaceAlias },
  test: {
    name: "server-cosmos",
    include: ["test/cosmos/**/*.cosmos.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
