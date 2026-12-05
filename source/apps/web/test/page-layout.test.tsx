import { cleanup } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import GlobalNotFound from "../app/global-not-found";
import styles from "../app/[locale]/layout.module.css";
import LocaleNotFound from "../app/[locale]/not-found";
import { sitePages } from "../site/pages";
import { renderDocument, renderInFrame, routeOf } from "./frame-helpers";

const navigation = vi.hoisted(() => ({ pathname: "/" }));
// The language next-intl resolves for the request (from the proxy's header).
const request = vi.hoisted(() => ({ locale: "en" }));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next-intl/server", async () => ({
  ...(await import("./intl-helpers")).intlServer,
  getLocale: () => Promise.resolve(request.locale),
}));

afterEach(cleanup);

const locales = ["en", "es"] as const;

const css = readFileSync(
  join(
    dirname(fileURLToPath(import.meta.url)),
    "..",
    "app",
    "[locale]",
    "layout.module.css",
  ),
  "utf8",
).replace(/\/\*[\s\S]*?\*\//g, "");

/** The declarations of a class of the layout's CSS Module, outside media queries. */
function declarationsOf(className: string): Map<string, string> {
  const block = new RegExp(`(^|\\n)\\.${className}\\s*\\{([^}]*)\\}`).exec(css);
  if (block?.[2] === undefined) throw new Error(`No rule for .${className}`);
  const declarations = new Map<string, string>();
  for (const [, name, value] of block[2].matchAll(/([\w-]+)\s*:\s*([^;]+);/g)) {
    if (name !== undefined && value !== undefined) {
      declarations.set(name, value.trim());
    }
  }
  return declarations;
}

/** A class of the layout's CSS Module (stable names under Vitest). */
function className(key: "page" | "main"): string {
  const name = styles[key];
  if (name === undefined) throw new Error(`No class ${key}`);
  return name;
}

function mainOf(container: HTMLElement): HTMLElement {
  const main = container.querySelector("main");
  if (main === null) throw new Error("No main");
  return main;
}

const stub = sitePages.find((page) => page.id === "reviews");
if (stub === undefined) throw new Error("No Reviews page in the D1 list");

describe("F-05 page layout", () => {
  it("F-05 AC-037 the page column is a flex column at least the window's height", () => {
    const page = declarationsOf("page");
    expect(page.get("display")).toBe("flex");
    expect(page.get("flex-direction")).toBe("column");
    expect(page.get("min-height")).toBe("100dvh");
  });

  it("F-05 AC-037 main grows to take the free space and never shrinks", () => {
    expect(declarationsOf("main").get("flex")).toBe("1 0 auto");
  });

  describe.each(locales)("in %s", (locale) => {
    it(`F-05 AC-037 a stub page in ${locale} uses the page column and the growing main`, async () => {
      request.locale = locale;
      const content = await routeOf(stub, locale).render();
      const { bodyClass, container } = await renderInFrame(locale, content);
      expect(bodyClass).toBe(className("page"));
      expect(mainOf(container).classList).toContain(className("main"));
    });

    it(`F-05 AC-037 the global not-found page in ${locale} uses the page column and the growing main`, async () => {
      request.locale = locale;
      navigation.pathname = locale === "en" ? "/missing" : "/es/missing";
      const { bodyClass, container } = await renderDocument(
        locale,
        await GlobalNotFound(),
      );
      expect(bodyClass).toBe(className("page"));
      expect(mainOf(container).classList).toContain(className("main"));
    });

    it(`F-05 AC-037 the locale not-found page in ${locale} uses the page column and the growing main`, async () => {
      request.locale = locale;
      const { bodyClass, container } = await renderInFrame(
        locale,
        <LocaleNotFound />,
      );
      expect(bodyClass).toBe(className("page"));
      expect(mainOf(container).classList).toContain(className("main"));
    });
  });
});
