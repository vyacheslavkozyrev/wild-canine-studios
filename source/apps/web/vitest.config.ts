import react from "@vitejs/plugin-react";
import { defineProject } from "vitest/config";
import { workspaceAlias } from "../../vitest.alias.js";

export default defineProject({
  resolve: { alias: workspaceAlias },
  plugins: [react()],
  test: {
    name: "web",
    environment: "jsdom",
    include: ["test/**/*.test.{ts,tsx}"],
    setupFiles: ["test/setup.ts"],
    // next-intl imports `next/server` without the `.js` extension, which Node's
    // ESM resolver refuses (next has no exports map); Vite resolves it when inlined.
    server: { deps: { inline: ["next-intl"] } },
  },
});
