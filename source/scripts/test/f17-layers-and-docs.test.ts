import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const source = resolve(import.meta.dirname, "../..");
const repo = resolve(source, "..");

function files(dir: string, pattern = /\.(ts|tsx|mjs)$/): string[] {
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
  const text = read(path);
  const found = [...text.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)];
  return found.map((match) => match[1] ?? "");
}

const rel = (path: string): string => relative(source, path);

describe("F-17 AC-045 the photo code sits in its layers", () => {
  const corePhotoFiles = files(join(source, "packages/core/src")).filter(
    (path) => /\/photo-[^/]*\.ts$/.test(path),
  );

  it("F-17 AC-045 core has the photo document and the photo rules modules", () => {
    const names = corePhotoFiles.map(rel);
    expect(names).toContain("packages/core/src/photo-documents.ts");
    expect(names).toContain("packages/core/src/photo-rules.ts");
  });

  it("F-17 AC-045 core photo modules import no other workspace and no Node built-in", () => {
    for (const path of corePhotoFiles) {
      for (const specifier of specifiers(path)) {
        const allowed =
          specifier.startsWith("./") ||
          specifier === "zod" ||
          specifier.startsWith("zod/");
        expect(allowed, `${rel(path)} imports ${specifier}`).toBe(true);
      }
    }
  });

  it("F-17 AC-045 core photo modules read no clock, randomness or environment", () => {
    for (const path of corePhotoFiles) {
      const text = read(path);
      expect(text, rel(path)).not.toMatch(
        /Date\.now\(|new Date\(\)|Math\.random\(|process\.env|globalThis/,
      );
    }
  });

  it("F-17 AC-045 the server keeps the photo storage code in server/src/photos", () => {
    const names = readdirSync(join(source, "packages/server/src/photos"));
    for (const name of [
      "upload.ts",
      "original-store-blob.ts",
      "preview-store.ts",
      "preview-queue.ts",
    ]) {
      expect(names).toContain(name);
    }
  });

  it("F-17 AC-045 no client file of web imports the server package or its photos folder", () => {
    const clientFiles = files(join(source, "apps/web")).filter((path) =>
      /^\s*["']use client["']/.test(read(path)),
    );
    expect(clientFiles.length).toBeGreaterThan(0);
    for (const path of clientFiles) {
      for (const specifier of specifiers(path)) {
        expect(
          specifier === "@wcs/server" ||
            specifier.startsWith("@wcs/server/") ||
            /packages\/server|server\/src\/photos/.test(specifier),
          `${rel(path)} imports ${specifier}`,
        ).toBe(false);
      }
    }
  });

  it("F-17 AC-045 the photo routes of web import only @wcs/server, @wcs/core, next and web files", () => {
    const routeFiles = [
      ...files(join(source, "apps/web/app/api/admin/bookings")).filter((path) =>
        path.includes("/photos/"),
      ),
      join(source, "apps/web/app/api/admin/photo-endpoint.ts"),
    ];
    expect(routeFiles.length).toBeGreaterThanOrEqual(7);
    for (const path of routeFiles) {
      const specs = specifiers(path);
      expect(specs.length, rel(path)).toBeGreaterThan(0);
      for (const specifier of specs) {
        const allowed =
          specifier.startsWith(".") ||
          specifier === "@wcs/server" ||
          specifier === "@wcs/core" ||
          specifier === "next/server" ||
          specifier.startsWith("node:");
        expect(allowed, `${rel(path)} imports ${specifier}`).toBe(true);
        expect(specifier).not.toMatch(/packages\/server|server\/src|repositor/);
      }
    }
  });

  it("F-17 AC-045 the boundary lint rules reject a photo module that breaks the direction", async () => {
    const eslint = new ESLint({ cwd: source });
    const lint = async (filePath: string, code: string) => {
      const [result] = await eslint.lintText(code, { filePath });
      return (result?.messages ?? []).filter(
        (message) => message.severity === 2,
      );
    };
    const coreBad = await lint(
      join(source, "packages/core/src/photo-rules.ts"),
      'import { something } from "@wcs/server";\nexport const x = something;\n',
    );
    expect(coreBad.length).toBeGreaterThan(0);
    const clientBad = await lint(
      join(source, "apps/web/app/admin/photo-client-probe.tsx"),
      '"use client";\nimport { something } from "@wcs/server";\nexport const x = something;\n',
    );
    expect(clientBad.length).toBeGreaterThan(0);
    const webBad = await lint(
      join(source, "apps/web/app/api/admin/photo-probe.ts"),
      'import { something } from "@azure/cosmos";\nexport const x = something;\n',
    );
    expect(webBad.length).toBeGreaterThan(0);
  });
});

describe("F-17 AC-046 the documents name the photo design and the local settings", () => {
  const architecture = read(join(repo, "spec/documents/architecture.md"));
  const claude = read(join(repo, "CLAUDE.md"));

  it("F-17 AC-046 architecture.md names the photo document and its four states", () => {
    const row = architecture
      .split("\n")
      .find((line) => line.startsWith("| `Photo` |"));
    expect(row).toBeDefined();
    for (const state of ["uploading", "processing", "ready", "failed"]) {
      expect(row).toContain(`\`${state}\``);
    }
    expect(row).toContain('type: "photo"');
  });

  it("F-17 AC-046 architecture.md names the photo-previews queue and the queue-started job", () => {
    const photos = architecture.slice(architecture.indexOf("**Photos.**"));
    expect(photos).toContain("`photo-previews`");
    expect(photos).toMatch(/queue[^.]*preview job[^.]*`jobs`/);
    expect(architecture).toMatch(/queue-started preview job/);
  });

  it("F-17 AC-046 CLAUDE.md names the local photo settings", () => {
    for (const name of [
      "PHOTOS_BLOB_CONNECTION",
      "PHOTOS_QUEUE_CONNECTION",
      "PHOTOS_QUEUE",
    ]) {
      expect(claude).toMatch(new RegExp(`\\b${name}\\b`));
    }
  });
});
