import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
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
  const found = [
    ...read(path).matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g),
  ];
  return found.map((match) => match[1] ?? "");
}

const rel = (path: string): string => relative(source, path);

// The delivery rules and the order's delivery transitions.
const coreDeliveryFiles = [
  "delivery",
  "delivery-rules",
  "order-state",
  "order-documents",
].map((name) => join(source, `packages/core/src/${name}.ts`));

describe("F-20 AC-044 core holds the pure delivery parts", () => {
  it("F-20 AC-044 core delivery modules import no other workspace and no Node built-in", () => {
    for (const path of coreDeliveryFiles) {
      for (const specifier of specifiers(path)) {
        const allowed =
          specifier.startsWith("./") ||
          specifier === "zod" ||
          specifier.startsWith("zod/");
        expect(allowed, `${rel(path)} imports ${specifier}`).toBe(true);
      }
    }
  });

  it("F-20 AC-044 core delivery modules read no clock, randomness or environment", () => {
    for (const path of coreDeliveryFiles) {
      expect(read(path), rel(path)).not.toMatch(
        /Date\.now\(|new Date\(|Math\.random\(|process\.env|globalThis|\bcrypto\b/,
      );
    }
  });
});

describe("F-20 AC-044 server holds the delivery logic and web only wraps it", () => {
  it("F-20 AC-044 no client file of web imports the server package or its delivery folder", () => {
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
            /packages\/server|server\/src\/delivery/.test(specifier),
          `${rel(path)} imports ${specifier}`,
        ).toBe(false);
      }
    }
  });

  it("F-20 AC-044 the delivery routes and components of web reach data only through @wcs/server and @wcs/core", () => {
    const folders = [
      "apps/web/app/api/gallery/[token]/download",
      "apps/web/app/api/gallery/[token]/download-zip",
      "apps/web/app/api/admin/bookings/[id]/delivery",
      "apps/web/components/gallery",
      "apps/web/components/admin/bookings",
    ];
    for (const folder of folders) {
      const folderFiles = files(join(source, folder));
      expect(folderFiles.length, folder).toBeGreaterThan(0);
      for (const path of folderFiles) {
        for (const specifier of specifiers(path)) {
          expect(specifier, `${rel(path)} imports ${specifier}`).not.toMatch(
            /packages\/server|server\/src|repositor|@azure\/|^stripe$|^fflate$/,
          );
        }
      }
    }
  });

  it("F-20 AC-044 the server delivery functions exist in server/src/delivery", () => {
    for (const name of ["download", "build-zip", "email", "admin", "queue"]) {
      expect(
        read(join(source, `packages/server/src/delivery/${name}.ts`)).length,
        name,
      ).toBeGreaterThan(0);
    }
  });
});

describe("F-20 AC-032 web holds no original blob address", () => {
  const webFiles = [
    ...files(join(source, "apps/web/app")),
    ...files(join(source, "apps/web/components")),
    ...files(join(source, "apps/web/messages"), /\.json$/),
  ];

  it("F-20 AC-032 no source or message of web holds a blob host or a SAS signature", () => {
    expect(webFiles.length).toBeGreaterThan(0);
    for (const path of webFiles) {
      expect(read(path), rel(path)).not.toMatch(
        /\.blob\.core\.windows\.net|[?&]sig=|\bsig=|\bsv=\d{4}/,
      );
    }
  });
});

describe("F-20 AC-045 the documents name the delivery queue and container", () => {
  const architecture = read(join(repo, "spec/documents/architecture.md"));
  const readme = read(join(repo, "infra/README.md"));

  it("F-20 AC-045 architecture.md and infra/README.md name the delivery-zip queue", () => {
    expect(architecture).toContain("`delivery-zip`");
    expect(architecture).toContain("`delivery-zip-poison`");
    expect(readme).toContain("`delivery-zip`");
    expect(readme).toContain("`delivery-zip-poison`");
  });

  it("F-20 AC-034 architecture.md and infra/README.md name the deliveries container", () => {
    expect(architecture).toContain("`deliveries`");
    expect(readme).toContain("`deliveries`");
  });
});
