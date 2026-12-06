// @vitest-environment node
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// The launch content leaves the site's code (F-07 AC-025): the content folder
// of web is gone, and no file of web outside its tests, and no read function
// of server, names the launch values or the seed data; they live in server's
// seed data, used by the seed script and the tests.

const sourceDir = resolve(import.meta.dirname, "../../..");
const webDir = join(sourceDir, "apps", "web");

const LAUNCH_NAMES = [
  "STUDIO",
  "SERVICE_AREA",
  "LAUNCH_SERVICES",
  "DEFAULT_PRICING_SETTINGS",
  "FEATURED_PHOTOS",
  "launchDocuments",
  "launchPhotos",
  "SEED_CONTENT_DIR",
] as const;

/** The launch names a source text uses as identifiers (an import, a
 * reference or a property such as `core.STUDIO`); comments and strings are
 * not identifiers, so they never count. */
function launchNamesIn(source: string): string[] {
  const used = new Set<string>();
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node)) used.add(node.text);
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile("source.tsx", source, ts.ScriptTarget.Latest));
  return LAUNCH_NAMES.filter((name) => used.has(name));
}

const SKIPPED = new Set(["node_modules", ".next", "test"]);

/** The TypeScript files under `dir`, tests and build output left out. */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return SKIPPED.has(entry.name) ? [] : sourceFiles(path);
    }
    return /\.(ts|tsx|mts)$/.test(entry.name) ? [path] : [];
  });
}

/** Each file that uses a launch name, with the names, as `<file>: <names>`. */
function offenders(files: readonly string[]): string[] {
  return files.flatMap((file) => {
    const names = launchNamesIn(readFileSync(file, "utf8"));
    return names.length === 0
      ? []
      : [`${relative(sourceDir, file)}: ${names.join(", ")}`];
  });
}

describe("F-07 AC-025 the launch content check catches faults", () => {
  it.each([
    ['import { STUDIO } from "@wcs/core";', ["STUDIO"]],
    ['import { SERVICE_AREA as area } from "@wcs/core";', ["SERVICE_AREA"]],
    ["const services = core.LAUNCH_SERVICES;", ["LAUNCH_SERVICES"]],
    [
      'import { launchDocuments, SEED_CONTENT_DIR } from "@wcs/server";',
      ["launchDocuments", "SEED_CONTENT_DIR"],
    ],
    ['import { STUDIO_TAG } from "@wcs/server";', []],
    ["// read STUDIO from the database instead", []],
    ["/* DEFAULT_PRICING_SETTINGS stays in core */", []],
    ['const url = "https://x"; const s = STUDIO;', ["STUDIO"]],
    ['const label = "FEATURED_PHOTOS";', []],
  ])("F-07 AC-025 %s names %j", (source, expected) => {
    expect(launchNamesIn(source)).toEqual(expected);
  });

  it("F-07 AC-025 names the file of a page that imports launch content", () => {
    const dir = mkdtempSync(join(tmpdir(), "wcs-launch-"));
    try {
      const page = join(dir, "page.tsx");
      const clean = join(dir, "clean.tsx");
      writeFileSync(
        page,
        'import { STUDIO } from "@wcs/core";\nexport const name = STUDIO.name;\n',
      );
      writeFileSync(clean, 'export const name = "studio";\n');
      expect(offenders([page, clean])).toEqual([
        `${relative(sourceDir, page)}: STUDIO`,
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("F-07 AC-025 the launch content leaves the site's code", () => {
  it("F-07 AC-025 web has no content folder", () => {
    expect(existsSync(join(webDir, "content"))).toBe(false);
  });

  it("F-07 AC-025 the check reads the site's code", () => {
    expect(sourceFiles(webDir).length).toBeGreaterThan(10);
  });

  it("F-07 AC-025 no file of web outside its tests reads launch content", () => {
    expect(offenders(sourceFiles(webDir))).toEqual([]);
  });

  it("F-07 AC-025 the read functions of server read no launch content", () => {
    const files = sourceFiles(
      join(sourceDir, "packages", "server", "src", "content"),
    );
    expect(files.length).toBeGreaterThan(0);
    expect(offenders(files)).toEqual([]);
  });
});
