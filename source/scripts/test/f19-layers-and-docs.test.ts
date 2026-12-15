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

const coreOrderFiles = [
  "order-documents",
  "order-lines",
  "order-share",
  "order-state",
  "order-total",
  "photo-selection",
].map((name) => join(source, `packages/core/src/${name}.ts`));

const orderComponents = ["order-card", "order-sheet", "gallery-selection"].map(
  (name) => join(source, `apps/web/components/gallery/${name}.tsx`),
);

describe("F-19 AC-043 core holds the pure order parts", () => {
  it("F-19 AC-043 core order modules import no other workspace and no Node built-in", () => {
    for (const path of coreOrderFiles) {
      for (const specifier of specifiers(path)) {
        const allowed =
          specifier.startsWith("./") ||
          specifier === "zod" ||
          specifier.startsWith("zod/");
        expect(allowed, `${rel(path)} imports ${specifier}`).toBe(true);
      }
    }
  });

  it("F-19 AC-043 core order modules read no clock, randomness or environment", () => {
    for (const path of coreOrderFiles) {
      expect(read(path), rel(path)).not.toMatch(
        /Date\.now\(|new Date\(\)|Math\.random\(|process\.env|globalThis|\bcrypto\b/,
      );
    }
  });
});

describe("F-19 AC-044 server holds the order logic and web only wraps it", () => {
  it("F-19 AC-044 no client file of web imports the server package or its orders folder", () => {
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
            /packages\/server|server\/src\/(orders|payments)/.test(specifier),
          `${rel(path)} imports ${specifier}`,
        ).toBe(false);
      }
    }
  });

  it("F-19 AC-044 the order routes, pages and components of web reach data only through @wcs/server and @wcs/core", () => {
    const folders = [
      "apps/web/app/api/gallery/[token]/selection",
      "apps/web/app/api/gallery/[token]/pay",
      "apps/web/app/api/gallery/[token]/confirm",
      "apps/web/app/[locale]/gallery",
      "apps/web/components/gallery",
    ];
    for (const folder of folders) {
      const folderFiles = files(join(source, folder));
      expect(folderFiles.length, folder).toBeGreaterThan(0);
      for (const path of folderFiles) {
        for (const specifier of specifiers(path)) {
          expect(specifier, `${rel(path)} imports ${specifier}`).not.toMatch(
            /packages\/server|server\/src|repositor|@azure\/|^stripe$/,
          );
        }
      }
    }
  });

  it("F-19 AC-044 the server order functions exist in server/src/orders", () => {
    for (const name of ["selection", "pay", "apply-payment", "share"]) {
      expect(
        read(join(source, `packages/server/src/orders/${name}.ts`)).length,
        name,
      ).toBeGreaterThan(0);
    }
  });
});

describe("F-19 AC-007 and AC-013 the browser computes no price", () => {
  // Cents amounts are formatted for display (a division by 100 in formatCents)
  // and never added, subtracted or multiplied in web.
  const arithmetic =
    /[cC]ents\w*(?:\)|\])?\s*[-+*]\s*[\w(]|[\w)\]]\s*[-+*]\s*\w*[cC]ents\b/;

  it("F-19 AC-013 the order components add, subtract or multiply no cent value", () => {
    for (const path of orderComponents) {
      const lines = read(path)
        .split("\n")
        .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line));
      for (const line of lines) {
        expect(line, `${rel(path)}: ${line.trim()}`).not.toMatch(arithmetic);
      }
    }
  });

  it("F-19 AC-013 the only division of a cent value is the display format in formatCents", () => {
    const withDivision = orderComponents.filter((path) =>
      /[cC]ents\w*\s*\/\s*\d/.test(read(path)),
    );
    expect(withDivision.map(rel)).toEqual([
      "apps/web/components/gallery/order-card.tsx",
    ]);
    expect(read(withDivision[0] ?? "")).toMatch(
      /export function formatCents[\s\S]*?cents \/ 100/,
    );
  });

  it("F-19 AC-007 the selection counts come from core, not from the components", () => {
    const text = read(join(source, "packages/core/src/photo-selection.ts"));
    expect(text).toMatch(/export function \w+/);
    expect(text).toMatch(/BookingTerms/);
    for (const path of orderComponents) {
      expect(read(path), rel(path)).not.toMatch(/computeOrderTotals/);
    }
  });
});

describe("F-19 AC-046 the documents name the order design", () => {
  const architecture = read(join(repo, "spec/documents/architecture.md"));
  const claude = read(join(repo, "CLAUDE.md"));

  it("F-19 AC-046 architecture.md names the order document and where the selection is stored", () => {
    const row = architecture
      .split("\n")
      .find((line) => line.startsWith("| `Order` |"));
    expect(row).toBeDefined();
    expect(row).toContain('type: "order"');
    expect(row).toContain("`bookings` container");
    expect(row).toContain("the selection");
    expect(row).toContain("`selecting`, `awaiting_payment`, `paid`");
  });

  it("F-19 AC-046 architecture.md records the open-session rule and the zero-balance path", () => {
    expect(architecture).toMatch(/Open-session rule: an order has at most one/);
    expect(architecture).toMatch(/Zero-balance path: when the balance is \$0/);
    const decision = architecture
      .split("\n")
      .find((line) => line.startsWith("46. **Photo selection and final"));
    expect(decision).toBeDefined();
    expect(decision).toContain("`computeOrderTotals`");
  });

  it("F-19 AC-046 CLAUDE.md says no new variable is needed and points to the checklist", () => {
    expect(claude).toMatch(
      /Payment of the balance \(F-19\) needs no new variable/,
    );
    expect(claude).toContain(
      "F-19-photo-selection-and-final-payment/checklist.md",
    );
  });
});

describe("F-19 AC-044 a server page calls no function of a client file", () => {
  const pages = files(join(source, "apps/web/app"), /^page\.tsx$/);
  const clientFiles = (): Set<string> =>
    new Set(
      files(join(source, "apps/web/components"), /\.tsx?$/)
        .filter((path) => /^\s*["']use client["']/.test(read(path)))
        .map((path) => path.replace(/\.tsx?$/, "")),
    );

  it("imports only components, not helper functions, from files marked use client", () => {
    const client = clientFiles();
    const offenders = pages.flatMap((page) =>
      [
        ...read(page).matchAll(
          /import\s+(?!type\b)\{([^}]*)\}\s+from\s+["']([^"']*components[^"']+)["']/g,
        ),
      ].flatMap((match) => {
        const target = resolve(join(page, ".."), match[2] ?? "");
        if (!client.has(target)) return [];
        // A client component may be rendered; a lower-case name is a function that would fail.
        return (match[1] ?? "")
          .split(",")
          .map((name) => name.trim())
          .filter((name) => /^[a-z]/.test(name))
          .map((name) => `${rel(page)} calls ${name} from ${rel(target)}`);
      }),
    );
    expect(offenders).toEqual([]);
  });
});
