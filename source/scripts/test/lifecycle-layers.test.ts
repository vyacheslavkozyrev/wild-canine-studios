import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = resolve(import.meta.dirname, "../..");
const repo = resolve(source, "..");

function files(dir: string, pattern = /\.(ts|tsx|mjs)$/): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return ["node_modules", ".next", "dist", "test"].includes(entry.name)
        ? []
        : files(path, pattern);
    }
    return pattern.test(entry.name) ? [path] : [];
  });
}

const read = (path: string): string => readFileSync(path, "utf8");

// Code without comments, so a word in a comment never fails or satisfies a check.
const code = (path: string): string =>
  read(path)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

// Every module specifier of static imports, re-exports and dynamic imports.
function specifiers(path: string): string[] {
  const found = [
    ...code(path).matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g),
  ];
  return found.map((match) => match[1] ?? "");
}

const rel = (path: string): string => relative(source, path);

const coreLifecycleFiles = [
  "gallery",
  "gallery-reminders",
  "gallery-restore",
  "gallery-documents",
].map((name) => join(source, `packages/core/src/${name}.ts`));

describe("F-21 AC-050 the lifecycle rules are pure functions in core", () => {
  it("F-21 AC-050 the lifecycle modules of core import only their own modules and zod", () => {
    for (const path of coreLifecycleFiles) {
      for (const specifier of specifiers(path)) {
        const allowed =
          specifier.startsWith("./") ||
          specifier === "zod" ||
          specifier.startsWith("zod/");
        expect(allowed, `${rel(path)} imports ${specifier}`).toBe(true);
      }
    }
  });

  it("F-21 AC-050 the lifecycle modules of core read no clock, randomness or environment", () => {
    for (const path of coreLifecycleFiles) {
      expect(code(path), rel(path)).not.toMatch(
        /Date\.now\(|new Date\(\)|Math\.random\(|process\.env|globalThis|\bcrypto\b/,
      );
    }
  });

  it("F-21 AC-050 core exports the closing, reminder and restoring rules", () => {
    const lifecycle = code(coreLifecycleFiles[0] ?? "");
    const reminders = code(coreLifecycleFiles[1] ?? "");
    const restore = code(coreLifecycleFiles[2] ?? "");
    for (const name of [
      "galleriesDue",
      "reopenedUntil",
      "restoringFee",
      "galleryLifecycleStatus",
    ]) {
      expect(lifecycle).toMatch(new RegExp(`export function ${name}\\(`));
    }
    expect(reminders).toMatch(/export function remindersDue\(/);
    expect(restore).toMatch(/export function canRestore\(/);
    expect(restore).toMatch(/export function classifyRestoringPayment\(/);
  });
});

describe("F-21 AC-050 web only wraps the change functions of server", () => {
  const restoreRoutes = files(
    join(source, "apps/web/app/api/gallery/[token]/restore"),
  );

  it("F-21 AC-050 the restore route exists and imports only @wcs/server, @wcs/core or the site's own helpers", () => {
    expect(restoreRoutes.length).toBeGreaterThan(0);
    for (const path of restoreRoutes) {
      for (const specifier of specifiers(path)) {
        const allowed =
          specifier === "@wcs/server" ||
          specifier === "@wcs/core" ||
          specifier.startsWith(".");
        expect(allowed, `${rel(path)} imports ${specifier}`).toBe(true);
        expect(specifier, `${rel(path)} imports ${specifier}`).not.toMatch(
          /packages\/server|server\/src|repositor|@azure\/|^stripe(\/|$)/,
        );
      }
    }
  });

  it("F-21 AC-050 web holds no storage deletion", () => {
    const webFiles = files(join(source, "apps/web"));
    expect(webFiles.length).toBeGreaterThan(0);
    for (const path of webFiles) {
      expect(code(path), rel(path)).not.toMatch(
        /deleteBlob|deleteIfExists|beginDelete|\bunlink(Sync)?\(|\brmSync\(|\brm\(/,
      );
    }
  });

  it("F-21 AC-050 the jobs timer imports only @wcs/server and @azure/functions", () => {
    const timer = join(source, "apps/jobs/src/gallery-lifecycle.ts");
    expect(specifiers(timer)).toContain("@wcs/server");
    for (const specifier of specifiers(timer)) {
      expect(
        ["@wcs/server", "@azure/functions"].includes(specifier),
        `${rel(timer)} imports ${specifier}`,
      ).toBe(true);
    }
  });
});

describe("F-21 AC-051 and AC-052 the documents name the timer and the reminder texts", () => {
  // The infrastructure side of AC-051 (Bicep settings, roles, runbook section)
  // is proven in infra-lifecycle.test.ts; only the other documents are checked here.
  const claudeAll = read(join(repo, "CLAUDE.md"));
  // The setup notes of this feature only: other features' notes name `func start` and the seed too.
  const claude =
    claudeAll
      .split("\n")
      .find((line) =>
        line.startsWith("Gallery closing, restoring and retention (F-21)"),
      ) ?? "";
  const architecture = read(join(repo, "spec/documents/architecture.md"));
  const runbook = read(join(repo, "infra/README.md"));

  it("F-21 AC-051 the F-21 setup notes exist in CLAUDE.md", () => {
    expect(claude.length).toBeGreaterThan(0);
  });

  it("F-21 AC-051 CLAUDE.md names the timer, its schedule setting and the two reminder texts", () => {
    for (const name of [
      "gallery-lifecycle",
      "GALLERY_LIFECYCLE_SCHEDULE",
      "gallery-closing-reminder",
      "gallery-deletion-reminder",
    ]) {
      expect(claude, name).toContain(name);
    }
  });

  it("F-21 AC-051 architecture.md has the closing and retention section and decision 48", () => {
    expect(architecture).toContain("**Closing and retention.**");
    expect(architecture).toMatch(/^48\. \*\*Gallery closing, restoring/m);
  });

  it("F-21 AC-051 the runbook has the Gallery lifecycle (F-21) section", () => {
    expect(runbook).toContain("\n## Gallery lifecycle (F-21)\n");
  });

  it("F-21 AC-052 CLAUDE.md says how to run the job once and to rerun the seed for the old texts", () => {
    expect(claude).toContain("func start");
    expect(claude).toContain("/admin/functions/gallery-lifecycle");
    expect(claude).toContain("npm run seed -w @wcs/server");
    expect(claude).toContain("## Closed gallery");
  });
});
