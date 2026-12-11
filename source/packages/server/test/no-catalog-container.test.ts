import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// F-33 AC-011, AC-017: the shared `catalog` container is gone. The word stays
// for the F-04 product catalog, CATALOG_TAG and the email catalog, so the scan
// looks for the ways a container is named, not for the bare word.

const here = dirname(fileURLToPath(import.meta.url));
const ROOTS = [
  join(here, "..", "src"),
  join(here, "..", "..", "..", "apps", "web"),
];
const SKIPPED = new Set(["node_modules", ".next", "test"]);
const SOURCE = /\.(ts|tsx|mts|mjs)$/;

function sources(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    if (SKIPPED.has(entry.name)) return [];
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return sources(path);
    return SOURCE.test(entry.name) && !entry.name.endsWith(".d.ts")
      ? [path]
      : [];
  });
}

const CONTAINER_USE = [
  /COSMOS_CONTAINERS\.catalog\b/,
  /\bcontainer\(\s*["'`]catalog["'`]/,
  /\bid:\s*["'`]catalog["'`]/,
  /\bcontainers?\b[^\n]*["'`]catalog["'`]/i,
  /`catalog`\s+container|["']catalog["']\s+container|container\s+(named\s+)?["'`]catalog["'`]/i,
  /\b(in|into|from|to) (the )?`catalog`/i,
  /\bin (the )?catalog container\b/i,
  /\b(stored|kept|held|lives?|written|read) (in|from|to) (the )?catalog\b/i,
];

describe("F-33 AC-011 no code uses a container named catalog", () => {
  const files = ROOTS.flatMap(sources);

  it("F-33 AC-011 scans the sources of server and web", () => {
    expect(files.length).toBeGreaterThan(100);
    for (const root of ROOTS) {
      expect(files.some((file) => file.startsWith(root))).toBe(true);
    }
  });

  it("F-33 AC-011 the patterns catch the ways a container is named", () => {
    const bad = [
      "COSMOS_CONTAINERS.catalog.id",
      'database.container("catalog")',
      'const spec = { id: "catalog" };',
      "// stored in `catalog`",
      "// the `catalog` container",
      "// a document stored in catalog",
      'const containers = ["content", "catalog"];',
    ];
    const good = [
      'export const CATALOG_TAG = "catalog";',
      "// the F-04 product catalog and the email catalog",
      "const catalog = checkCatalog(services);",
    ];
    for (const line of bad) {
      expect(
        CONTAINER_USE.some((pattern) => pattern.test(line)),
        line,
      ).toBe(true);
    }
    for (const line of good) {
      expect(
        CONTAINER_USE.some((pattern) => pattern.test(line)),
        line,
      ).toBe(false);
    }
  });

  it("F-33 AC-011 AC-017 no source names catalog as a container", () => {
    const found = files.flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .flatMap((line, index) =>
          CONTAINER_USE.some((pattern) => pattern.test(line))
            ? [`${file}:${index + 1}: ${line.trim()}`]
            : [],
        ),
    );
    expect(found).toEqual([]);
  });

  it("F-33 AC-011 the map has no catalog container", async () => {
    const { COSMOS_CONTAINERS } =
      await import("../src/repositories/cosmos/sdk");
    expect(Object.keys(COSMOS_CONTAINERS)).not.toContain("catalog");
  });
});
