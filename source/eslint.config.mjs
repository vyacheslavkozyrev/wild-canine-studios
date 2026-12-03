import js from "@eslint/js";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import importX from "eslint-plugin-import-x";
import tseslint from "typescript-eslint";
import noServerInClient from "./eslint/no-server-in-client.mjs";

const root = import.meta.dirname;
const sourceFiles = "**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}";
const webFiles = [`apps/web/${sourceFiles}`];
const jobsFiles = [`apps/jobs/${sourceFiles}`];
const coreFiles = [`packages/core/${sourceFiles}`];
const serverFiles = [`packages/server/${sourceFiles}`];

// Keeps a workspace (`target` folder) away from other workspaces: by package
// name or subpath, by a dynamic import() and by a relative path into their folders.
function boundary({ target, packages, folders, reason }) {
  const names = packages.map((name) => name.replaceAll("/", "\\x2F")).join("|");
  return {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          {
            group: packages.flatMap((name) => [name, `${name}/*`]),
            message: reason,
          },
        ],
      },
    ],
    "no-restricted-syntax": [
      "error",
      {
        selector: `ImportExpression[source.value=/^(${names})($|\\x2F)/]`,
        message: reason,
      },
    ],
    "import-x/no-restricted-paths": [
      "error",
      {
        basePath: root,
        zones: folders.map((from) => ({ target, from, message: reason })),
      },
    ],
  };
}

const coreBoundary = boundary({
  target: "./packages/core",
  packages: ["@wcs/server", "@wcs/web", "@wcs/jobs"],
  folders: ["./packages/server", "./apps"],
  reason: "core imports no other workspace (architecture.md §1).",
});

const coreIsPure =
  "core is pure: no clock, no randomness and no outside state (architecture.md §1).";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/",
      "**/dist/",
      "**/.next/",
      "**/coverage/",
      "**/next-env.d.ts",
    ],
  },
  js.configs.recommended,
  tseslint.configs.strict,
  ...nextCoreWebVitals.map((config) => ({ ...config, files: webFiles })),
  {
    files: webFiles,
    settings: { next: { rootDir: "apps/web/" } },
  },
  {
    files: [sourceFiles],
    plugins: { "import-x": importX },
    settings: {
      "import-x/resolver-next": [
        importX.createNodeResolver({
          extensions: [
            ".ts",
            ".tsx",
            ".mts",
            ".cts",
            ".js",
            ".jsx",
            ".mjs",
            ".cjs",
            ".json",
          ],
        }),
      ],
    },
  },
  {
    files: coreFiles,
    rules: {
      ...coreBoundary,
      "import-x/no-nodejs-modules": "error",
      "import-x/no-extraneous-dependencies": [
        "error",
        {
          packageDir: [`${root}/packages/core`, root],
          devDependencies: [
            `${root}/packages/core/test/**`,
            `${root}/packages/core/vitest.config.ts`,
          ],
          includeInternal: true,
        },
      ],
      "no-restricted-properties": [
        "error",
        { object: "Date", property: "now", message: coreIsPure },
        { object: "Math", property: "random", message: coreIsPure },
        { object: "process", property: "env", message: coreIsPure },
      ],
      "no-restricted-globals": [
        "error",
        ...["globalThis", "global", "window", "self"].map((name) => ({
          name,
          message: coreIsPure,
        })),
      ],
      "no-restricted-syntax": [
        ...coreBoundary["no-restricted-syntax"],
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: coreIsPure,
        },
        {
          selector: "CallExpression[callee.name='Date']",
          message: coreIsPure,
        },
      ],
    },
  },
  {
    files: serverFiles,
    rules: boundary({
      target: "./packages/server",
      packages: ["@wcs/web", "@wcs/jobs"],
      folders: ["./apps"],
      reason: "server never imports web or jobs (architecture.md §1).",
    }),
  },
  {
    files: webFiles,
    plugins: { local: { rules: { "no-server-in-client": noServerInClient } } },
    rules: {
      ...boundary({
        target: "./apps/web",
        packages: ["@wcs/jobs"],
        folders: ["./apps/jobs"],
        reason: "web and jobs never import each other (architecture.md §1).",
      }),
      "local/no-server-in-client": "error",
    },
  },
  {
    files: jobsFiles,
    rules: boundary({
      target: "./apps/jobs",
      packages: ["@wcs/web"],
      folders: ["./apps/web"],
      reason: "web and jobs never import each other (architecture.md §1).",
    }),
  },
);
