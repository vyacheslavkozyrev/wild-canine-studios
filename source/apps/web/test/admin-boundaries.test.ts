import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The admin area keeps the layers of architecture decision 30 (F-08 AC-044):
// its pages read through the read functions, never a repository, the SDK or
// the site's own `/api`; its client components never import `@wcs/server`
// and send changes only to `/api/admin/…`, through `useAdminSave`.

const adminFolders = ["app/admin", "components/admin"];

const files = adminFolders.flatMap((folder) =>
  readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file))
    .map((file) => join(folder, file).split("\\").join("/")),
);

const sourceOf = (file: string) => readFileSync(file, "utf8");
const isClient = (source: string) => /^\s*["']use client["']/.test(source);

const importsOf = (source: string) => [
  ...source.matchAll(
    /import\s+(?!type\b)\{([^}]*)\}\s+from\s+["']([^"']+)["']/g,
  ),
];
const namesOf = (list: string) =>
  list
    .split(",")
    .map(
      (part) =>
        part
          .trim()
          .replace(/^type\s+/, "")
          .split(/\s+as\s+/)[0] ?? "",
    )
    .filter((name) => name !== "");
/** The admin file a relative import points at, when it is one of ours. */
const resolveImport = (from: string, specifier: string) => {
  if (!specifier.startsWith(".")) return undefined;
  const base = join(from, "..", specifier).split("\\").join("/");
  return [`${base}.tsx`, `${base}.ts`].find((file) => files.includes(file));
};

/** What a client component must never import. */
const SERVER_IMPORT =
  /from\s+["'](?:@wcs\/server|@azure\/[^"']+|[^"']*repositor[^"']*)["']/;
/** What a page must never touch: a repository, the SDK, or a fetch. */
const PAGE_ACCESS = /repositor|@azure\/cosmos|\bfetch\(|["'`]\/api\//i;
/** An address of the site's own API written in the code. */
const API_PATH = /["'`](\/api\/[^"'`]*)/g;

const apiPaths = (source: string) =>
  [...source.matchAll(API_PATH)].map((match) => match[1] ?? "");

describe("F-08 AC-044 the admin files keep the layers", () => {
  const clients = files.filter((file) => isClient(sourceOf(file)));
  const pages = files.filter((file) => /(^|\/)page\.tsx$/.test(file));

  it("F-08 AC-044 admin client components import neither @wcs/server nor a repository and send only to /api/admin/, through useAdminSave", () => {
    expect(clients).toContain("components/admin/content/studio-form.tsx");
    for (const file of clients) {
      const source = sourceOf(file);
      expect(source, file).not.toMatch(SERVER_IMPORT);
      for (const path of apiPaths(source)) {
        expect(path, file).toMatch(/^\/api\/admin\//);
      }
      const sends = /\bfetch\(/.test(source);
      expect(sends, file).toBe(file.endsWith("form/use-admin-save.ts"));
    }
  });

  it("F-08 AC-044 admin pages reach no repository, SDK or /api", () => {
    expect(pages).toContain("app/admin/(frame)/content/studio/page.tsx");
    for (const file of pages)
      expect(sourceOf(file), file).not.toMatch(PAGE_ACCESS);
  });

  it("F-10 AC-025 a server file imports only components from a client module, never a constant or function (it would be a client reference)", () => {
    const offenders: string[] = [];
    for (const file of files.filter((f) => !isClient(sourceOf(f)))) {
      for (const [, names, from] of importsOf(sourceOf(file))) {
        const target = resolveImport(file, from ?? "");
        if (target === undefined || !isClient(sourceOf(target))) continue;
        for (const name of namesOf(names ?? "")) {
          if (!/^[A-Z][A-Za-z0-9]*[a-z][A-Za-z0-9]*$/.test(name))
            offenders.push(`${file}: ${name}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it.each([
    [
      `import { ADDED_QUERY, PhotoForm } from "./photo-form";`,
      ["ADDED_QUERY", "PhotoForm"],
    ],
    [`import { a as B, type C } from "./x";`, ["a", "C"]],
  ])("F-10 AC-025 the import check reads %s as %j", (source, names) => {
    const [match] = importsOf(source);
    expect(namesOf(match?.[1] ?? "")).toEqual(names);
  });

  it.each([
    [`import { x } from "@wcs/server";`, true, []],
    [`import type { y } from "../server/repositories/types";`, true, []],
    [`import { z } from "@wcs/core";`, false, []],
    [`fetch(\`/api/content/\${id}\`)`, false, ["/api/content/${id}"]],
  ])("F-08 AC-044 the checks of %s find %s and %j", (source, server, paths) => {
    expect(SERVER_IMPORT.test(source)).toBe(server);
    expect(apiPaths(source)).toEqual(paths);
  });
});
