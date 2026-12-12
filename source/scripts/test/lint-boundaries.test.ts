import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");
const eslint = new ESLint({ cwd: root });

// Lints code given as text, as if it were a file at `path` inside the repository; nothing is written to disk.
async function lint(path: string, code: string): Promise<string[]> {
  const results = await eslint.lintText(code, { filePath: join(root, path) });
  return results
    .flatMap((result) => result.messages)
    .map((message) => message.ruleId ?? message.message);
}

const coreFile = "packages/core/src/boundary.ts";
const serverFile = "packages/server/src/boundary.ts";
const webFile = "apps/web/app/boundary.tsx";
const jobsFile = "apps/jobs/src/boundary.ts";

describe("lint configuration", () => {
  it("F-01 AC-009 the lint step fails on any warning", () => {
    const manifest = JSON.parse(
      readFileSync(join(root, "package.json"), "utf8"),
    ) as { scripts: Record<string, string> };
    expect(manifest.scripts.lint).toMatch(/^eslint \. .*--max-warnings=0\b/);
  });

  it("F-01 AC-009 one configuration covers every workspace with the TypeScript rules", async () => {
    const code = "export const value: any = 1;\n";
    for (const file of [coreFile, serverFile, webFile, jobsFile]) {
      expect(await lint(file, code)).toContain(
        "@typescript-eslint/no-explicit-any",
      );
    }
  });

  it("F-01 AC-009 applies the Next.js rules in web only", async () => {
    const code = 'export const link = <a href="/">Home</a>;\n';
    expect(await lint(webFile, code)).toContain(
      "@next/next/no-html-link-for-pages",
    );
    expect(await lint("apps/jobs/src/boundary.tsx", code)).not.toContain(
      "@next/next/no-html-link-for-pages",
    );
  });
});

describe("core imports", () => {
  it.each([
    ["@wcs/server", 'import { a } from "@wcs/server";\nexport { a };\n'],
    ["@wcs/web", 'import { a } from "@wcs/web";\nexport { a };\n'],
    ["@wcs/jobs", 'import { a } from "@wcs/jobs/src/index";\nexport { a };\n'],
  ])("F-01 AC-010 fails when core imports %s", async (_name, code) => {
    expect(await lint(coreFile, code)).toContain("no-restricted-imports");
  });

  it("F-01 AC-010 fails when core imports another workspace dynamically", async () => {
    const code = 'export const a = import("@wcs/server");\n';
    expect(await lint(coreFile, code)).toContain("no-restricted-syntax");
  });

  it("F-01 AC-010 fails when core reaches another workspace by a relative path", async () => {
    const code = 'import { a } from "../../server/src/index";\nexport { a };\n';
    expect(await lint(coreFile, code)).toContain(
      "import-x/no-restricted-paths",
    );
  });

  it.each([
    ["fs", 'import fs from "fs";\nexport { fs };\n'],
    [
      "node:fs",
      'import { readFileSync } from "node:fs";\nexport { readFileSync };\n',
    ],
    ["node:crypto", 'export * from "node:crypto";\n'],
  ])(
    "F-01 AC-010 fails when core imports the Node.js built-in %s",
    async (_name, code) => {
      expect(await lint(coreFile, code)).toContain(
        "import-x/no-nodejs-modules",
      );
    },
  );

  it.each([
    ["react", 'import { useState } from "react";\nexport { useState };\n'],
    [
      "@azure/functions",
      'import { app } from "@azure/functions";\nexport { app };\n',
    ],
    ["vitest", 'import { it } from "vitest";\nexport { it };\n'],
  ])(
    "F-01 AC-010 fails when core source imports %s, outside its dependencies",
    async (_name, code) => {
      expect(await lint(coreFile, code)).toContain(
        "import-x/no-extraneous-dependencies",
      );
    },
  );

  it("F-01 AC-010 passes when a core test imports the test runner", async () => {
    const code = 'import { it } from "vitest";\nexport { it };\n';
    expect(await lint("packages/core/test/boundary.test.ts", code)).toEqual([]);
  });

  it("F-01 AC-010 passes when core imports its own modules", async () => {
    const code = 'export * from "./index";\n';
    expect(await lint(coreFile, code)).toEqual([]);
  });
});

describe("server, web and jobs imports", () => {
  it.each([
    [serverFile, "@wcs/web"],
    [serverFile, "@wcs/jobs"],
    [webFile, "@wcs/jobs"],
    [jobsFile, "@wcs/web"],
  ])("F-01 AC-011 fails when %s imports %s", async (file, name) => {
    const code = `import { a } from "${name}";\nexport { a };\n`;
    expect(await lint(file, code)).toContain("no-restricted-imports");
  });

  it.each([
    [serverFile, "@wcs/web/app/api/health/route"],
    [serverFile, "@wcs/jobs"],
    [webFile, "@wcs/jobs"],
    [jobsFile, "@wcs/web"],
  ])("F-01 AC-011 fails when %s imports %s dynamically", async (file, name) => {
    const code = `export const a = import("${name}");\n`;
    expect(await lint(file, code)).toContain("no-restricted-syntax");
  });

  it("F-01 AC-011 passes for a dynamic import of a similarly named package", async () => {
    const code = 'export const a = import("@wcs/webhooks");\n';
    expect(await lint(serverFile, code)).not.toContain("no-restricted-syntax");
  });

  it.each([
    [serverFile, "../../../apps/web/app/api/health/route"],
    [serverFile, "../../../apps/jobs/src/index"],
    [webFile, "../../jobs/src/index"],
    [jobsFile, "../../web/app/api/health/route"],
  ])(
    "F-01 AC-011 fails when %s reaches %s by a relative path",
    async (file, path) => {
      const code = `import * as a from "${path}";\nexport { a };\n`;
      expect(await lint(file, code)).toContain("import-x/no-restricted-paths");
    },
  );

  it.each([
    [serverFile, "@wcs/core"],
    [webFile, "@wcs/server"],
    [jobsFile, "@wcs/server"],
  ])(
    "F-01 AC-011 passes when %s imports %s, in the allowed direction",
    async (file, name) => {
      const code = `import { a } from "${name}";\nexport { a };\n`;
      expect(await lint(file, code)).toEqual([]);
    },
  );
});

describe("client components", () => {
  it.each([
    ['import * as a from "@wcs/server";\nexport { a };\n'],
    ['import { a } from "@wcs/server/src/index";\nexport { a };\n'],
    ['import "@wcs/server";\n'],
    ['export * from "@wcs/server";\n'],
    ['export { a } from "@wcs/server";\n'],
    ['export const load = () => import("@wcs/server/src/index");\n'],
    ["export const load = () => import(`@wcs/server`);\n"],
    ['export const a = require("@wcs/server");\n'],
    ['import a = require("@wcs/server");\nexport { a };\n'],
    [
      'import * as a from "../../../packages/server/src/index";\nexport { a };\n',
    ],
  ])(
    'F-01 AC-012 fails when a "use client" file imports @wcs/server: %s',
    async (body) => {
      expect(await lint(webFile, `"use client";\n${body}`)).toContain(
        "local/no-server-in-client",
      );
    },
  );

  it('F-01 AC-012 fails when "use client" follows another directive', async () => {
    const code = '"use strict";\n"use client";\nexport * from "@wcs/server";\n';
    expect(await lint(webFile, code)).toContain("local/no-server-in-client");
  });

  it("F-01 AC-012 passes when a server component imports @wcs/server", async () => {
    const code = 'import { a } from "@wcs/server";\nexport { a };\n';
    expect(await lint(webFile, code)).toEqual([]);
  });

  it('F-01 AC-012 passes when "use client" is not a leading directive', async () => {
    const code =
      'import * as a from "@wcs/server";\n"use client";\nexport { a };\n';
    expect(await lint(webFile, code)).not.toContain(
      "local/no-server-in-client",
    );
  });

  it.each([
    ['import * as a from "@wcs/core";\nexport { a };\n'],
    ['export const load = () => import("@wcs/serverless");\n'],
    ['import * as a from "./server";\nexport { a };\n'],
  ])('F-01 AC-012 passes when a "use client" file imports %s', async (body) => {
    expect(await lint(webFile, `"use client";\n${body}`)).toEqual([]);
  });
});

describe("clock and outside state in core", () => {
  it.each([
    ["Date.now()", "no-restricted-properties"],
    ["new Date()", "no-restricted-syntax"],
    ["Date()", "no-restricted-syntax"],
    ["Math.random()", "no-restricted-properties"],
    ["process.env.STRIPE_KEY", "no-restricted-properties"],
    ["globalThis.Date.now()", "no-restricted-globals"],
    ["new globalThis.Date()", "no-restricted-globals"],
  ])("F-01 AC-013 fails when core reads %s", async (expression, rule) => {
    expect(
      await lint(coreFile, `export const value = ${expression};\n`),
    ).toContain(rule);
  });

  it("F-01 AC-013 passes for new Date(value) with an argument", async () => {
    const code = "export const at = (value: number) => new Date(value);\n";
    expect(await lint(coreFile, code)).toEqual([]);
  });

  it("F-01 AC-013 allows the clock outside core", async () => {
    const code = "export const now = () => Date.now();\n";
    expect(await lint(serverFile, code)).toEqual([]);
  });
});

describe("database SDK", () => {
  const cosmosFile = "packages/server/src/repositories/cosmos/sample.ts";

  it.each([
    [
      "@azure/cosmos",
      'import { CosmosClient } from "@azure/cosmos";\nexport { CosmosClient };\n',
    ],
    [
      "@azure/identity",
      'import { ManagedIdentityCredential } from "@azure/identity";\nexport { ManagedIdentityCredential };\n',
    ],
    ["a subpath", 'export * from "@azure/cosmos/dist/index";\n'],
    [
      "a type",
      'import type { Container } from "@azure/cosmos";\nexport type { Container };\n',
    ],
    ["a re-export", 'export { CosmosClient } from "@azure/cosmos";\n'],
  ])(
    "F-07 AC-008 passes when a Cosmos DB repository imports %s",
    async (_name, code) => {
      expect(await lint(cosmosFile, code)).toEqual([]);
    },
  );

  it.each([
    "packages/server/src/repositories/memory.ts",
    "packages/server/src/content/read.ts",
    "packages/server/src/seed/seed.ts",
    "packages/server/src/index.ts",
    "packages/server/test/repositories-cosmos.test.ts",
    coreFile,
    webFile,
    jobsFile,
    "scripts/sample.ts",
  ])("F-07 AC-008 fails when %s imports the database SDK", async (file) => {
    for (const name of ["@azure/cosmos", "@azure/identity"]) {
      const code = `import * as a from "${name}";\nexport { a };\n`;
      expect(await lint(file, code)).toContain("no-restricted-imports");
    }
  });

  it.each([serverFile, webFile, "scripts/sample.ts"])(
    "F-07 AC-008 fails when %s imports the database SDK dynamically",
    async (file) => {
      const code = 'export const a = import("@azure/cosmos");\n';
      expect(await lint(file, code)).toContain("no-restricted-syntax");
    },
  );

  const blobStoreFile = "packages/server/src/portfolio/image-store-blob.ts";

  it("F-10 AC-007 lets the Blob image store sign in with the managed identity", async () => {
    const code =
      'import { ManagedIdentityCredential } from "@azure/identity";\nexport { ManagedIdentityCredential };\n';
    expect(await lint(blobStoreFile, code)).toEqual([]);
  });

  it("F-10 AC-007 keeps the Cosmos DB SDK out of the Blob image store", async () => {
    const code =
      'import { CosmosClient } from "@azure/cosmos";\nexport { CosmosClient };\n';
    expect(await lint(blobStoreFile, code)).toContain("no-restricted-imports");
  });

  it("F-10 AC-007 keeps the identity exception to the Blob image store file", async () => {
    const code =
      'import { ManagedIdentityCredential } from "@azure/identity";\nexport { ManagedIdentityCredential };\n';
    expect(
      await lint("packages/server/src/portfolio/image-store.ts", code),
    ).toContain("no-restricted-imports");
  });

  it("F-07 AC-008 keeps the server boundary inside the Cosmos DB repositories", async () => {
    const code = 'import { a } from "@wcs/web";\nexport { a };\n';
    expect(await lint(cosmosFile, code)).toContain("no-restricted-imports");
  });
});

describe("repository imports", () => {
  // Relative paths name existing files: the rule skips a path it cannot resolve.
  it.each([
    ["packages/server/src/content/read.ts", "../repositories/types"],
    ["packages/server/src/content/change.ts", "../repositories/memory"],
    ["packages/server/src/booking/request-session.ts", "../repositories/types"],
    ["packages/server/src/seed/seed.ts", "../repositories/memory-policies"],
    ["packages/server/src/repositories/memory.ts", "./types"],
    ["packages/server/src/repositories/cosmos/factory.ts", "../types"],
    ["packages/server/src/index.ts", "./repositories/types"],
    [
      "packages/server/test/contracts/sample.ts",
      "../../src/repositories/types",
    ],
  ])("F-07 AC-014 passes when %s imports %s", async (file, path) => {
    const code = `export * from "${path}";\n`;
    expect(await lint(file, code)).toEqual([]);
  });

  it.each([
    [serverFile, "./repositories/memory"],
    ["packages/server/src/content.ts", "./repositories/types"],
    ["packages/server/src/seed.ts", "./repositories/memory-policies"],
    ["packages/server/src/email/send.ts", "../repositories/types"],
    ["packages/server/src/content-extra/read.ts", "../repositories/types"],
    [
      "packages/server/src/payments/stripe.ts",
      "../repositories/memory-policies",
    ],
    [webFile, "../../../packages/server/src/repositories/memory"],
    [jobsFile, "../../../packages/server/src/repositories/types"],
  ])("F-07 AC-014 fails when %s imports %s", async (file, path) => {
    const code = `import * as a from "${path}";\nexport { a };\n`;
    expect(await lint(file, code)).toContain("import-x/no-restricted-paths");
  });

  it.each([
    [webFile, "@wcs/server/src/repositories/memory"],
    [webFile, "@wcs/server/src/repositories/cosmos/factory"],
    [jobsFile, "@wcs/server/src/repositories"],
  ])(
    "F-07 AC-014 fails when %s imports %s by a deep package path",
    async (file, name) => {
      const code = `import * as a from "${name}";\nexport { a };\n`;
      expect(await lint(file, code)).toContain("no-restricted-imports");
    },
  );

  it("F-07 AC-014 fails when a server module imports a repository dynamically by a relative path", async () => {
    const code = 'export const a = import("./repositories/memory");\n';
    expect(await lint(serverFile, code)).toContain(
      "import-x/no-restricted-paths",
    );
  });

  it("F-07 AC-014 fails when web imports a repository dynamically", async () => {
    const code =
      'export const a = import("@wcs/server/src/repositories/memory");\n';
    expect(await lint(webFile, code)).toContain("no-restricted-syntax");
  });
});

describe("presentation layer", () => {
  const presentationFiles = [
    "apps/web/app/[locale]/page.tsx",
    "apps/web/app/[locale]/layout.tsx",
    "apps/web/components/home/hero.tsx",
    "apps/web/app/api/studio/route.ts",
    "apps/web/site/catalog-values.ts",
  ];

  it.each(
    presentationFiles.flatMap((file) =>
      [
        "createMemoryRepositories",
        "createMemoryServiceRepository",
        "createCosmosRepositories",
        "repositoriesFromEnv",
        "seedContent",
        "launchDocuments",
        "SEED_CONTENT_DIR",
      ].map((name) => [file, name] as const),
    ),
  )(
    "F-07 AC-018 fails when %s imports %s from @wcs/server",
    async (file, name) => {
      const code = `import { ${name} as a } from "@wcs/server";\nexport { a };\n`;
      expect(await lint(file, code)).toContain("no-restricted-imports");
    },
  );

  it("F-07 AC-018 fails when a page imports all of @wcs/server as a namespace", async () => {
    const code = 'import * as a from "@wcs/server";\nexport { a };\n';
    expect(await lint(presentationFiles[0] ?? "", code)).toContain(
      "no-restricted-imports",
    );
  });

  it("F-07 AC-018 fails when a page imports the database SDK", async () => {
    const code =
      'import { CosmosClient } from "@azure/cosmos";\nexport { CosmosClient };\n';
    expect(await lint(presentationFiles[0] ?? "", code)).toContain(
      "no-restricted-imports",
    );
  });

  it.each([
    ["apps/web/site/content.ts", "repositoriesFromEnv"],
    ["apps/web/test/content-helpers.ts", "createMemoryRepositories"],
    ["apps/web/test/sample.test.ts", "launchDocuments"],
    ["apps/web/app/[locale]/page.tsx", "createContentReader"],
    ["apps/web/app/[locale]/page.tsx", "STUDIO_TAG"],
  ])("F-07 AC-018 passes when %s imports %s", async (file, name) => {
    const code = `import { ${name} as a } from "@wcs/server";\nexport { a };\n`;
    expect(await lint(file, code)).toEqual([]);
  });

  it.each([
    ["apps/web/site/content.ts", "@wcs/jobs"],
    ["apps/web/site/content.ts", "@azure/cosmos"],
    ["apps/web/test/sample.test.ts", "@wcs/jobs"],
    ["apps/web/test/sample.test.ts", "@azure/cosmos"],
  ])(
    "F-01 AC-011 F-07 AC-018 %s, an exception to the presentation rule, still fails importing %s",
    async (file, name) => {
      const code = `import { a } from "${name}";\nexport { a };\n`;
      expect(await lint(file, code)).toContain("no-restricted-imports");
    },
  );

  it.each([
    ['fetch("/api/studio")'],
    ['fetch("/api")'],
    ["fetch(`/api/pages/${id}`)"],
    ['globalThis.fetch("/api/services?x=1")'],
    ['window.fetch("/api/portfolio/featured")'],
    ['fetch(new URL("/api/policies/terms", base))'],
    ['fetch(new Request("/api/studio"))'],
  ])("F-07 AC-018 fails when web calls %s", async (call) => {
    const code = `declare const id: string;\ndeclare const base: string;\nexport const a = ${call};\n`;
    for (const file of presentationFiles) {
      expect(await lint(file, code), file).toContain("local/no-own-api");
    }
  });

  it.each([
    ['fetch("https://api.stripe.com/v1/charges")'],
    ['fetch("https://example.com/api/studio")'],
    ['fetch(new URL("https://example.com/api/studio"))'],
    ['fetch("/apis")'],
    ["fetch(address)"],
  ])("F-07 AC-018 passes when web calls %s", async (call) => {
    const code = `declare const address: string;\nexport const a = ${call};\n`;
    expect(await lint(presentationFiles[0] ?? "", code)).not.toContain(
      "local/no-own-api",
    );
  });
});

describe("payment SDK and database SDK imports", () => {
  it.each([
    ["stripe", webFile],
    ["stripe", coreFile],
    ["stripe/lib/stripe", serverFile],
    ["@azure/cosmos", webFile],
    ["@azure/cosmos", coreFile],
  ])("F-16 AC-037 fails when %s is imported in %s", async (name, file) => {
    const code = `import * as a from "${name}";\nexport { a };\n`;
    expect(await lint(file, code)).toContain("no-restricted-imports");
  });

  it("F-16 AC-037 fails when stripe is imported dynamically in web", async () => {
    const code = 'export const a = import("stripe");\n';
    expect(await lint(webFile, code)).toContain("no-restricted-syntax");
  });

  it("F-16 AC-037 passes when the Stripe adapter imports stripe", async () => {
    const code = 'import * as a from "stripe";\nexport { a };\n';
    expect(
      await lint("packages/server/src/payments/stripe-adapter.ts", code),
    ).not.toContain("no-restricted-imports");
  });

  it("F-16 AC-037 does not take the webhook route path for the stripe package", async () => {
    const code =
      'import * as a from "../../api/stripe/webhook/route";\nexport { a };\n';
    expect(await lint(webFile, code)).not.toContain("no-restricted-imports");
  });
});
