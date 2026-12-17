import js from "@eslint/js";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import importX from "eslint-plugin-import-x";
import tseslint from "typescript-eslint";
import noOwnApi from "./eslint/no-own-api.mjs";
import noServerInClient from "./eslint/no-server-in-client.mjs";

const root = import.meta.dirname;
const sourceFiles = "**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}";
const webFiles = [`apps/web/${sourceFiles}`];
const jobsFiles = [`apps/jobs/${sourceFiles}`];
const coreFiles = [`packages/core/${sourceFiles}`];
const serverFiles = [`packages/server/${sourceFiles}`];

// The database SDK is used only by the Cosmos DB repositories (F-07 AC-008).
const databaseSdk = {
  packages: ["@azure/cosmos", "@azure/identity"],
  reason:
    "Only the Cosmos DB repositories (server/src/repositories/cosmos/) use the database SDK (architecture.md decision 30).",
};

// The payment SDK is used only by the Stripe adapter (F-16 AC-037).
const paymentSdk = {
  packages: ["stripe"],
  reason:
    "Only server/src/payments/stripe-adapter.ts imports the stripe SDK (architecture.md decision 43).",
};

// The repositories are called only by the read and change functions
// (server/src/content/, server/src/booking/ for the F-14 request,
// server/src/release/ for the F-15 release texts and signatures) and the
// seed script (server/src/seed/) (F-07 AC-014).
// The package entry (server/src/index.ts) re-exports them for the tests of web.
const repositoriesReason =
  "Only the read and change functions and the seed script import the repositories (architecture.md decision 30).";
const repositoriesByName = {
  packages: ["@wcs/server/src/repositories"],
  reason: repositoriesReason,
};
const repositoryZones = [
  {
    target: [
      "./packages/server/src/!(repositories|content|booking|release|seed|index.ts)",
      "./packages/server/src/!(repositories|content|booking|release|seed)/**",
    ],
    from: "./packages/server/src/repositories",
    message: repositoriesReason,
  },
  {
    target: "./apps",
    from: "./packages/server/src/repositories",
    message: repositoriesReason,
  },
];

// The pages, layouts, components and route handlers of web read through the
// read functions: they import no repository, the factory or the seed from the
// package entry of server (F-07 AC-018). Only web/site/content.ts builds the
// repositories; the tests of web fill in-memory ones.
const repositoryNames = {
  group: ["@wcs/server"],
  importNamePattern:
    "^(createMemory|createCosmos|repositoriesFromEnv$|cosmosSettingsFromEnv$|seedContent$|runSeed$|launchDocuments$|SEED_CONTENT_DIR$|splitSeedFile$)",
  message:
    "Pages and components call the read functions, never a repository, the factory or the seed (architecture.md decision 30).",
};

// Forbids importing packages (by name or subpath, statically or by a dynamic
// import()), each group with its own reason, and the `names` patterns (an
// import of given names from a package).
function restrictedImports(groups, names = []) {
  return {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          ...groups.map(({ packages, reason }) => ({
            // Anchored at the root, so a relative path through a folder
            // named `stripe` (the web app's `api/stripe/webhook` route) is
            // not taken for the package.
            group: packages.flatMap((name) => [`/${name}`, `/${name}/*`]),
            message: reason,
          })),
          ...names,
        ],
      },
    ],
    "no-restricted-syntax": [
      "error",
      ...groups.map(({ packages, reason }) => {
        const names = packages
          .map((name) => name.replaceAll("/", "\\x2F"))
          .join("|");
        return {
          selector: `ImportExpression[source.value=/^(${names})($|\\x2F)/]`,
          message: reason,
        };
      }),
    ],
  };
}

// Keeps a workspace (`target` folder) away from other workspaces: by package
// name or subpath, by a dynamic import() and by a relative path into their
// folders. Every workspace also keeps the database SDK and the repositories
// rules; `sdk: false` is only for the Cosmos DB repositories.
function boundary({
  target,
  packages,
  folders,
  reason,
  sdk = true,
  stripe = true,
  names,
}) {
  return {
    ...restrictedImports(
      [
        { packages, reason },
        ...(sdk ? [databaseSdk] : []),
        ...(stripe ? [paymentSdk] : []),
        repositoriesByName,
      ],
      names,
    ),
    "import-x/no-restricted-paths": [
      "error",
      {
        basePath: root,
        zones: [
          ...folders.map((from) => ({ target, from, message: reason })),
          ...repositoryZones,
        ],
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

const serverBoundary = {
  target: "./packages/server",
  packages: ["@wcs/web", "@wcs/jobs"],
  folders: ["./apps"],
  reason: "server never imports web or jobs (architecture.md §1).",
};

const webBoundary = {
  target: "./apps/web",
  packages: ["@wcs/jobs"],
  folders: ["./apps/jobs"],
  reason: "web and jobs never import each other (architecture.md §1).",
};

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
    files: [sourceFiles],
    rules: restrictedImports([databaseSdk, repositoriesByName]),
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
    rules: boundary(serverBoundary),
  },
  {
    files: ["packages/server/src/repositories/cosmos/**"],
    rules: boundary({ ...serverBoundary, sdk: false }),
  },
  {
    // The Blob image store, the copy queue and the agreement store sign in with the managed
    // identity, like the Cosmos DB factory, but must not use the database SDK.
    files: [
      "packages/server/src/portfolio/image-store-blob.ts",
      "packages/server/src/release/queue.ts",
      "packages/server/src/release/agreement-store.ts",
      "packages/server/src/photos/original-store-blob.ts",
      "packages/server/src/delivery/store-blob.ts",
      "packages/server/src/photos/storage-delete.ts",
      "packages/server/src/photos/preview-store.ts",
      "packages/server/src/photos/preview-queue.ts",
      "packages/server/src/delivery/queue.ts",
    ],
    rules: boundary({
      ...serverBoundary,
      sdk: false,
      names: [
        {
          group: ["@azure/cosmos", "@azure/cosmos/*"],
          message: databaseSdk.reason,
        },
      ],
    }),
  },
  {
    files: [
      "packages/server/src/payments/stripe-adapter.ts",
      // The adapter test signs sample payloads with the SDK, offline.
      "packages/server/test/payment-gateway.test.ts",
      "packages/server/test/payments-restoring-gateway.test.ts",
    ],
    rules: boundary({ ...serverBoundary, stripe: false }),
  },
  {
    files: webFiles,
    plugins: {
      local: {
        rules: {
          "no-server-in-client": noServerInClient,
          "no-own-api": noOwnApi,
        },
      },
    },
    rules: {
      ...boundary(webBoundary),
      "local/no-server-in-client": "error",
    },
  },
  {
    files: webFiles,
    ignores: ["apps/web/test/**", "apps/web/site/content.ts"],
    rules: {
      ...boundary({ ...webBoundary, names: [repositoryNames] }),
      "local/no-own-api": "error",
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
