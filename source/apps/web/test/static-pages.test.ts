import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import * as layout from "../app/[locale]/layout";
import * as about from "../app/[locale]/about/page";
import * as contact from "../app/[locale]/contact/page";
import * as faq from "../app/[locale]/faq/page";
import * as home from "../app/[locale]/page";
import * as policy from "../app/[locale]/policies/[policy]/page";
import * as services from "../app/[locale]/services/page";
import { policyIds } from "../site/pages";

// The content pages are built statically (F-06 AC-029): home, services,
// about, FAQ, contact and the eight policies, in both languages, are
// prerendered when the site is built, and nothing reads a content file when a
// visitor asks for a page.

vi.mock("next-intl/server", async () => ({
  ...(await import("./intl-helpers")).intlServer,
}));

const webDir = process.cwd();

const contentPages = [
  ["home", home],
  ["services", services],
  ["about", about],
  ["faq", faq],
  ["contact", contact],
  ["policies/[policy]", policy],
] as const;

describe("F-06 AC-029 the content pages are prerendered", () => {
  it.each(contentPages)(
    'F-06 AC-029 the %s page is static: dynamic = "error" fails the build if it reads the request',
    (_page, module) => {
      expect(module.dynamic).toBe("error");
    },
  );

  it("F-06 AC-029 every page is built in English and Spanish, and no other language is served", () => {
    expect(layout.generateStaticParams()).toEqual([
      { locale: "en" },
      { locale: "es" },
    ]);
    expect(layout.dynamicParams).toBe(false);
  });

  it("F-06 AC-029 the eight policy pages are built, and no other policy address is served", () => {
    expect(policy.generateStaticParams()).toEqual(
      policyIds.map((id) => ({ policy: id })),
    );
    expect(policy.generateStaticParams()).toHaveLength(8);
    expect(policy.dynamicParams).toBe(false);
  });
});

/** The relative imports of a source file, resolved to files. */
function importsOf(file: string): string[] {
  const source = readFileSync(file, "utf8");
  const specifiers = [
    ...source.matchAll(/(?:from|import)\s*["'](\.{1,2}\/[^"']+)["']/g),
  ].flatMap((match) => match[1] ?? []);
  return specifiers.flatMap((specifier) => {
    const base = resolve(dirname(file), specifier);
    const found = [
      base,
      `${base}.ts`,
      `${base}.tsx`,
      join(base, "index.ts"),
      join(base, "index.tsx"),
    ].find(
      (candidate) => existsSync(candidate) && statSync(candidate).isFile(),
    );
    return found !== undefined && /\.tsx?$/.test(found) ? [found] : [];
  });
}

/** The files a file reaches through its relative imports, itself included. */
function reached(
  file: string,
  importsOfFile: (file: string) => string[],
): Set<string> {
  const seen = new Set<string>();
  const queue = [file];
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    if (seen.has(next)) continue;
    seen.add(next);
    queue.push(...importsOfFile(next));
  }
  return seen;
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file))
    .map((file) => join(dir, file));
}

/** Client files (run in the browser, at request time) and the loader files
 * among what they reach, as `client → loader`. */
function clientsReachingLoaders(
  files: readonly string[],
  loaders: readonly string[],
  importsOfFile: (file: string) => string[],
  isClient: (file: string) => boolean,
): string[] {
  return files.filter(isClient).flatMap((client) => {
    const from = reached(client, importsOfFile);
    return loaders
      .filter((loader) => from.has(loader))
      .map(
        (loader) => `${relative(webDir, client)} → ${relative(webDir, loader)}`,
      );
  });
}

function isClientFile(file: string): boolean {
  return /^\s*["']use client["']/.test(readFileSync(file, "utf8"));
}

describe("F-06 AC-029 no content file is read at request time", () => {
  const loaders = [
    join(webDir, "content", "load.ts"),
    join(webDir, "content", "policies.ts"),
  ];
  const files = [
    ...sourceFiles(join(webDir, "app")),
    ...sourceFiles(join(webDir, "components")),
  ];

  it("F-06 AC-029 the check finds a client file that reaches the loader", () => {
    const graph: Record<string, string[]> = {
      "/w/menu.tsx": ["/w/text.ts"],
      "/w/text.ts": ["/w/content/load.ts"],
      "/w/page.tsx": ["/w/content/load.ts"],
    };
    expect(
      clientsReachingLoaders(
        Object.keys(graph),
        ["/w/content/load.ts"],
        (file) => graph[file] ?? [],
        (file) => file === "/w/menu.tsx",
      ),
    ).toEqual([
      `${relative(webDir, "/w/menu.tsx")} → ${relative(webDir, "/w/content/load.ts")}`,
    ]);
  });

  it("F-06 AC-029 the app has client files and the check follows their imports", () => {
    const clients = files.filter(isClientFile);
    expect(clients.length).toBeGreaterThan(0);
    const policyPage = join(
      webDir,
      "app",
      "[locale]",
      "policies",
      "[policy]",
      "page.tsx",
    );
    expect(reached(policyPage, importsOf)).toContain(loaders[0]);
  });

  it("F-06 AC-029 no client file reaches the content loader; only the prerendered pages read the files", () => {
    expect(
      clientsReachingLoaders(files, loaders, importsOf, isClientFile),
    ).toEqual([]);
  });
});
