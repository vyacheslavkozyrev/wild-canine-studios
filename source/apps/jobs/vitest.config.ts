import { defineProject } from "vitest/config";
import { workspaceAlias } from "../../vitest.alias.js";

export default defineProject({
  resolve: { alias: workspaceAlias },
  test: {
    name: "jobs",
    include: ["test/**/*.test.ts"],
  },
});
