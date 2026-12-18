import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = resolve(import.meta.dirname, "../..");
const repo = resolve(source, "..");

function files(dir: string, pattern = /\.(ts|tsx|mjs)$/): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return ["node_modules", ".next", "dist"].includes(entry.name)
        ? []
        : files(path, pattern);
    }
    return pattern.test(entry.name) ? [path] : [];
  });
}

const read = (path: string): string => readFileSync(path, "utf8");

// Every module specifier of static imports, re-exports and dynamic imports.
function specifiers(path: string): string[] {
  const found = [
    ...read(path).matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g),
  ];
  return found.map((match) => match[1] ?? "");
}

const rel = (path: string): string => relative(source, path);
const inSource = (...parts: string[]): string => join(source, ...parts);

const coreReviewFiles = [
  "review",
  "review-documents",
  "review-invitation",
  "review-view",
  "review-spam",
  "schemas/review-submission",
].map((name) => inSource(`packages/core/src/${name}.ts`));

const isServerImport = (specifier: string): boolean =>
  specifier === "@wcs/server" ||
  specifier.startsWith("@wcs/server/") ||
  /packages\/server|server\/src/.test(specifier);

// Every folder of web that holds review routes, pages or components.
const reviewWebFolders = [
  "apps/web/app/[locale]/review",
  "apps/web/app/[locale]/reviews",
  "apps/web/app/api/review",
  "apps/web/app/api/admin/reviews",
  "apps/web/app/api/admin/bookings/[id]/review-invitation",
  "apps/web/app/admin/(frame)/reviews",
  "apps/web/components/review",
  "apps/web/components/reviews",
  "apps/web/components/admin/reviews",
];
const reviewWebFiles = [
  ...reviewWebFolders.flatMap((folder) => files(inSource(folder))),
  inSource("apps/web/app/api/review-endpoint.ts"),
  inSource("apps/web/components/admin/photos/review-invitation-panel.tsx"),
];
const serverReviewFiles = files(inSource("packages/server/src/reviews"));

describe("F-22 AC-044 core holds the pure review parts", () => {
  it("F-22 AC-044 core review modules import no other workspace and no Node built-in", () => {
    for (const path of coreReviewFiles) {
      for (const specifier of specifiers(path)) {
        const allowed =
          specifier.startsWith("./") ||
          specifier.startsWith("../") ||
          specifier === "zod" ||
          specifier.startsWith("zod/");
        expect(allowed, `${rel(path)} imports ${specifier}`).toBe(true);
      }
    }
  });

  it("F-22 AC-044 core review modules read no clock, randomness or environment", () => {
    for (const path of coreReviewFiles) {
      expect(read(path), rel(path)).not.toMatch(
        /Date\.now\(|new Date\(\s*\)|Math\.random\(|process\.env|globalThis|\bcrypto\b/,
      );
    }
  });
});

describe("F-22 AC-020 web only wraps the server functions", () => {
  it("F-22 AC-020 no client file of the review code imports the server package", () => {
    const clientFiles = reviewWebFiles.filter((path) =>
      /^\s*["']use client["']/.test(read(path)),
    );
    expect(
      clientFiles.filter(
        (path) =>
          path.includes("components/review/") ||
          path.includes("components/reviews/") ||
          path.includes("components/admin/reviews/"),
      ).length,
    ).toBeGreaterThan(0);
    for (const path of clientFiles) {
      for (const specifier of specifiers(path)) {
        expect(
          isServerImport(specifier),
          `${rel(path)} imports ${specifier}`,
        ).toBe(false);
      }
    }
  });

  it("F-22 AC-020 the review routes and pages reach data only through @wcs/server and @wcs/core", () => {
    for (const folder of reviewWebFolders) {
      expect(files(inSource(folder)).length, folder).toBeGreaterThan(0);
    }
    for (const path of reviewWebFiles) {
      for (const specifier of specifiers(path)) {
        expect(specifier, `${rel(path)} imports ${specifier}`).not.toMatch(
          /packages\/server|server\/src|repositor|@azure\/|^stripe$/,
        );
      }
      expect(read(path), rel(path)).not.toMatch(
        /\brepositories\.\w+\.|CosmosClient/,
      );
    }
  });

  it("F-22 AC-020 the server review functions exist in server/src/reviews", () => {
    for (const name of ["read", "submit", "admin", "invitation", "token"]) {
      expect(
        read(inSource(`packages/server/src/reviews/${name}.ts`)).length,
        name,
      ).toBeGreaterThan(0);
    }
  });
});

describe("F-22 AC-007 AC-044 no review code logs private data", () => {
  it("F-22 AC-044 the review server modules and the review routes call no console and no logger", () => {
    expect(serverReviewFiles.length).toBeGreaterThan(0);
    for (const path of [...serverReviewFiles, ...reviewWebFiles]) {
      expect(read(path), rel(path)).not.toMatch(
        /\bconsole\s*\.|\blogger\b|\bcontext\.(log|warn|error)\b|\bcontext\.log\b/,
      );
    }
  });

  it("F-22 AC-007 the raw token appears only in the link: the server stores a hash", () => {
    const token = read(inSource("packages/server/src/reviews/token.ts"));
    expect(token).toContain("sha256");
    expect(token).toContain("reviewLink");
    for (const path of serverReviewFiles) {
      expect(read(path), rel(path)).not.toMatch(/throw new Error\([^)]*token/i);
    }
  });
});

describe("F-22 AC-026 a stored submission is never edited", () => {
  it("F-22 AC-026 no exported function of server/src/reviews is an edit, update or modify function", () => {
    const names = serverReviewFiles.flatMap((path) =>
      [
        ...read(path).matchAll(
          /^export\s+(?:async\s+)?(?:function|const)\s+(\w+)/gm,
        ),
      ].map((match) => match[1] ?? ""),
    );
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      expect(name, name).not.toMatch(/^(edit|update|modify|amend|rewrite)/i);
    }
  });

  it("F-22 AC-026 the review routes accept no PUT, PATCH or DELETE", () => {
    const routes = reviewWebFiles.filter((path) => /route\.ts$/.test(path));
    expect(routes.length).toBeGreaterThan(0);
    for (const path of routes) {
      expect(read(path), rel(path)).not.toMatch(
        /export\s+(?:async\s+)?(?:function|const)\s+(PUT|PATCH|DELETE)\b/,
      );
    }
  });
});

describe("F-22 AC-007 the documents name the review link and decision 49", () => {
  const architecture = read(join(repo, "spec/documents/architecture.md"));
  const claude = read(join(repo, "CLAUDE.md"));
  const checklist = read(
    join(repo, "spec/specifications/F-22-reviews/checklist.md"),
  );

  it("F-22 AC-007 architecture.md records decision 49 with the token hash and the GALLERY_COOKIE_SECRET use", () => {
    expect(architecture).toMatch(/^49\. \*\*Reviews/m);
    expect(architecture).toContain("`GALLERY_COOKIE_SECRET`");
  });

  it("F-22 AC-007 CLAUDE.md names the review link and the secret use", () => {
    expect(claude).toMatch(/review link/i);
    expect(claude).toContain("GALLERY_COOKIE_SECRET");
  });

  it("F-22 AC-007 the checklist names the review link and the secret", () => {
    expect(checklist).toMatch(/review link/i);
    expect(checklist).toContain("GALLERY_COOKIE_SECRET");
  });
});
