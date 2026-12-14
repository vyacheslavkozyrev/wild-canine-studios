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

const coreGalleryFiles = ["access", "publish", "attempts", "documents"].map(
  (name) => join(source, `packages/core/src/gallery-${name}.ts`),
);

describe("F-18 AC-043 core holds the pure gallery parts", () => {
  it("F-18 AC-043 core gallery modules import no other workspace and no Node built-in", () => {
    for (const path of coreGalleryFiles) {
      for (const specifier of specifiers(path)) {
        const allowed =
          specifier.startsWith("./") ||
          specifier === "zod" ||
          specifier.startsWith("zod/");
        expect(allowed, `${rel(path)} imports ${specifier}`).toBe(true);
      }
    }
  });

  it("F-18 AC-043 core gallery modules read no clock, randomness or environment", () => {
    for (const path of coreGalleryFiles) {
      expect(read(path), rel(path)).not.toMatch(
        /Date\.now\(|new Date\(\)|Math\.random\(|process\.env|globalThis|\bcrypto\b/,
      );
    }
  });
});

describe("F-18 AC-044 server holds the gallery logic and web only wraps it", () => {
  it("F-18 AC-044 no client file of web imports the server package or its gallery folder", () => {
    const clientFiles = files(join(source, "apps/web")).filter((path) =>
      /^\s*["']use client["']/.test(read(path)),
    );
    expect(
      clientFiles.filter((path) => path.includes("components/gallery")).length,
    ).toBeGreaterThan(0);
    for (const path of clientFiles) {
      for (const specifier of specifiers(path)) {
        expect(
          specifier === "@wcs/server" ||
            specifier.startsWith("@wcs/server/") ||
            /packages\/server|server\/src\/gallery/.test(specifier),
          `${rel(path)} imports ${specifier}`,
        ).toBe(false);
      }
    }
  });

  it("F-18 AC-044 the gallery routes, pages and components of web reach data only through @wcs/server and @wcs/core", () => {
    const folders = [
      "apps/web/app/api/gallery",
      "apps/web/app/api/admin/bookings/[id]/gallery",
      "apps/web/app/[locale]/gallery",
      "apps/web/components/gallery",
    ];
    for (const folder of folders) {
      const folderFiles = files(join(source, folder));
      expect(folderFiles.length, folder).toBeGreaterThan(0);
      for (const path of folderFiles) {
        for (const specifier of specifiers(path)) {
          expect(specifier, `${rel(path)} imports ${specifier}`).not.toMatch(
            /packages\/server|server\/src|repositor|@azure\//,
          );
        }
      }
    }
  });

  it("F-18 AC-044 the boundary lint rules reject a gallery module that breaks the direction", async () => {
    const eslint = new ESLint({ cwd: source });
    const lint = async (filePath: string, code: string) => {
      const [result] = await eslint.lintText(code, { filePath });
      return (result?.messages ?? []).filter(
        (message) => message.severity === 2,
      );
    };
    const coreBad = await lint(
      join(source, "packages/core/src/gallery-access.ts"),
      'import { something } from "@wcs/server";\nexport const x = something;\n',
    );
    expect(coreBad.length).toBeGreaterThan(0);
    const clientBad = await lint(
      join(source, "apps/web/components/gallery/client-probe.tsx"),
      '"use client";\nimport { something } from "@wcs/server";\nexport const x = something;\n',
    );
    expect(clientBad.length).toBeGreaterThan(0);
    for (const folder of [
      "apps/web/app/api/gallery/probe.ts",
      "apps/web/app/api/admin/bookings/[id]/gallery/probe.ts",
      "apps/web/app/[locale]/gallery/probe.ts",
      "apps/web/components/gallery/probe.ts",
    ]) {
      const webBad = await lint(
        join(source, folder),
        'import { something } from "@azure/cosmos";\nexport const x = something;\n',
      );
      expect(webBad.length, folder).toBeGreaterThan(0);
    }
  });
});

describe("F-18 AC-045 the documents name the gallery design", () => {
  const architecture = read(join(repo, "spec/documents/architecture.md"));
  const claude = read(join(repo, "CLAUDE.md"));

  it("F-18 AC-045 architecture.md names the gallery document, the derived link token and the signed cookie", () => {
    const row = architecture
      .split("\n")
      .find((line) => line.startsWith("| `Session gallery` |"));
    expect(row).toBeDefined();
    expect(row).toContain('type: "gallery"');
    expect(row).toContain("`bookings` container");
    expect(architecture).toMatch(/derived as the base64url HMAC-SHA256/);
    expect(architecture).toMatch(
      /unlocked-session cookie is signed with `GALLERY_COOKIE_SECRET`/,
    );
  });

  it("F-18 AC-045 architecture.md records decision 45 with the in-memory attempt guard", () => {
    const decision = architecture
      .split("\n")
      .find((line) => line.startsWith("45. **Client gallery"));
    expect(decision).toBeDefined();
    expect(decision).toContain("`GalleryAttemptGuard`");
    expect(decision).toMatch(/in memory/);
    expect(decision).toContain("`GALLERY_COOKIE_SECRET`");
  });

  it("F-18 AC-045 CLAUDE.md and the web .env.example name GALLERY_COOKIE_SECRET", () => {
    expect(claude).toMatch(/\bGALLERY_COOKIE_SECRET\b/);
    expect(read(join(source, "apps/web/.env.example"))).toMatch(
      /^GALLERY_COOKIE_SECRET=/m,
    );
  });
});

describe("F-18 AC-045 the new variable reaches the web app from Key Vault", () => {
  it("F-18 AC-045 web.bicep wires GALLERY_COOKIE_SECRET from the Key Vault secret", () => {
    const bicep = read(join(repo, "infra/modules/web.bicep"));
    expect(bicep).toMatch(
      /name:\s*'GALLERY_COOKIE_SECRET',\s*secretRef:\s*'gallery-cookie-secret'/,
    );
    expect(bicep).toMatch(
      /var secretNames = \[[^\]]*'gallery-cookie-secret'[^\]]*\]/,
    );
    expect(bicep).toMatch(/keyVaultUrl: '\$\{vaultUri\}secrets\/\$\{name\}'/);
  });
});
