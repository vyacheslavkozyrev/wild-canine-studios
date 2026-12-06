import { cleanup, render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import AdminLayout, * as layout from "../app/admin/layout";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";
import { messagesFor } from "./intl-helpers";
import { fragmentsOf } from "./message-fragments";

// The texts of the English-only admin area (F-08 D3): all in
// `messages/admin.en.json` under `Admin`, none in the public message files,
// and none written in an admin file (AC-020).

afterEach(cleanup);

/** The folders (from the web app's folder) whose files belong to the admin area. */
const adminFolders = ["app/admin", "components/admin", "admin"];

function filesIn(folder: string): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file))
    .map((file) => join(folder, file).split("\\").join("/"));
}

const adminFiles = [...adminFolders.flatMap(filesIn), "i18n/admin.ts"];

function flatten(value: unknown, prefix = ""): Map<string, unknown> {
  const into = new Map<string, unknown>();
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    for (const [key, inner] of Object.entries(value)) {
      for (const entry of flatten(inner, prefix ? `${prefix}.${key}` : key)) {
        into.set(...entry);
      }
    }
  } else {
    into.set(prefix, value);
  }
  return into;
}

const admin = flatten(adminMessages);

/**
 * The message keys a source file uses that its messages lack. A key is read
 * from `t("…")` (and `t.rich`, `t.markup`, `t.raw`, `t.has`) and from
 * `adminTranslator()("…")`, relative to a namespace of the file:
 * `useTranslations("…")`, or `Admin` for `adminTranslator()`.
 */
function missingKeys(source: string, messages: Map<string, unknown>) {
  const namespaces = [
    ...[...source.matchAll(/useTranslations\(\s*"([^"]+)"/g)].map(
      (match) => match[1] ?? "",
    ),
    ...(source.includes("adminTranslator()") ? ["Admin"] : []),
  ];
  const keys = [
    ...source.matchAll(
      /(?:\bt(?:\.(?:rich|markup|raw|has))?|adminTranslator\(\))\(\s*"([^"]+)"/g,
    ),
  ].map((match) => match[1] ?? "");
  return keys.filter(
    (key) =>
      !(namespaces.length === 0 ? [""] : namespaces).some((namespace) =>
        messages.has(namespace === "" ? key : `${namespace}.${key}`),
      ),
  );
}

/** The ways an admin file could reach the public texts: the request's
 * translator (which reads `en.json` or `es.json`) or the files themselves. */
const publicTexts = [/\bgetTranslations\b/, /messages\/e[ns]\.json/];

function readsPublicTexts(source: string): boolean {
  return publicTexts.some((pattern) => pattern.test(source));
}

const namingAttributes = ["aria-label", "alt", "title", "placeholder"];

/** The literal parts of the admin messages, longest first. */
const adminFragments = [...admin.values()]
  .filter((value): value is string => typeof value === "string")
  .flatMap(fragmentsOf)
  .sort((a, b) => b.length - a.length);

/**
 * The texts (one per text node) and accessible names written in attributes
 * of the rendered document that are not made of the admin messages and the
 * given data (the Google name): once those are taken out, a letter is left.
 */
function writtenInAdminCode(data: readonly string[] = []): string[] {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const shown: string[] = [];
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const text = node.textContent?.trim() ?? "";
    if (text !== "") shown.push(text);
  }
  for (const element of document.body.querySelectorAll("*")) {
    for (const name of namingAttributes) {
      const value = element.getAttribute(name);
      if (value !== null && value !== "") shown.push(value);
    }
  }
  const sources = [...adminFragments, ...data].sort(
    (a, b) => b.length - a.length,
  );
  return shown.filter((text) => {
    let rest = text;
    for (const source of sources) rest = rest.split(source).join(" ");
    return /\p{L}/u.test(rest);
  });
}

function renderInAdmin(ui: ReactNode) {
  return render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      {ui}
    </NextIntlClientProvider>,
  );
}

function propsOf<P>(element: unknown): P {
  if (!isValidElement(element)) throw new Error("Not an element");
  return (element as ReactElement<P>).props;
}

describe("F-08 AC-020 the admin message file", () => {
  it("F-08 AC-020 holds every text under the one namespace Admin, none empty", () => {
    expect(Object.keys(adminMessages)).toEqual(["Admin"]);
    const empty = [...admin].filter(
      ([, value]) => typeof value !== "string" || value.trim() === "",
    );
    expect(empty).toEqual([]);
  });

  it("F-08 AC-020 holds the frame and sign-in texts of the screens", () => {
    expect(admin.get("Admin.Brand.tag")).toBe("Admin");
    expect(admin.get("Admin.Frame.viewSite")).toBe("View site");
    expect(admin.get("Admin.Frame.signOut")).toBe("Sign out");
    expect(admin.get("Admin.SignIn.button")).toBe("Sign in with Google");
    expect(admin.get("Admin.SignIn.refused")).toBe(
      "This Google account can't sign in to the admin area.",
    );
    expect(admin.get("Admin.NotConfigured.title")).toBe(
      "Sign-in isn't set up.",
    );
    expect(
      [...admin.keys()].filter((key) => key.startsWith("Admin.Sections.")),
    ).toHaveLength(9);
  });

  it.each(["en", "es"])(
    "F-08 AC-020 the public file %s.json holds no admin key",
    (locale) => {
      expect(Object.keys(messagesFor(locale))).not.toContain("Admin");
    },
  );
});

describe("F-08 AC-020 the admin files take their texts from admin.en.json", () => {
  it("F-08 AC-020 the check reads the admin layout", () => {
    expect(adminFiles).toContain("app/admin/layout.tsx");
  });

  it.each(adminFiles)("F-08 AC-020 every key %s uses exists", (file) => {
    expect(missingKeys(readFileSync(file, "utf8"), admin)).toEqual([]);
  });

  it.each(adminFiles)(
    "F-08 AC-020 %s never reads the public message files",
    (file) => {
      expect(readsPublicTexts(readFileSync(file, "utf8"))).toBe(false);
    },
  );

  it.each([
    [`const t = useTranslations("Admin.Frame"); t("signOut");`, []],
    [`const t = useTranslations("Admin.Frame"); t("logOut");`, ["logOut"]],
    [`const t = adminTranslator(); t.rich("SignIn.button");`, []],
    [`adminTranslator()("Metadata.missing")`, ["Metadata.missing"]],
    [`t("Admin.Frame.menu")`, []],
    [
      `const t = useTranslations("Admin.Frame"); t("Admin.Frame.menu");`,
      ["Admin.Frame.menu"],
    ],
    [`const t = useTranslations("Admin"); t("Frame.menu");`, []],
  ])("F-08 AC-020 the key check of %s finds %j", (source, missing) => {
    expect(missingKeys(source, admin)).toEqual(missing);
  });

  it.each([
    [`const t = await getTranslations({ locale });`, true],
    [`import en from "../../messages/en.json";`, true],
    [`import es from "../messages/es.json";`, true],
    [`import { adminMessages } from "../../i18n/admin";`, false],
  ])("F-08 AC-020 the public-texts check of %s says %s", (source, expected) => {
    expect(readsPublicTexts(source)).toBe(expected);
  });

  it("F-08 AC-020 the no-hard-coded-text check passes the admin messages and the data, and finds a text or a name written in the code", () => {
    renderInAdmin(
      <nav aria-label="Admin sections">
        <a href="#site">View site</a>
        <span>Signed in as Timofey</span>
        <button type="button">Log out</button>
        <a href="#home" aria-label="Go home">
          →
        </a>
      </nav>,
    );
    expect(writtenInAdminCode(["Timofey"])).toEqual(["Log out", "Go home"]);
  });
});

describe("F-08 the admin root layout", () => {
  const html = AdminLayout({ children: <p id="page" /> });
  const body = propsOf<{ children: ReactNode }>(html).children;
  const provider = propsOf<{ children: ReactNode }>(body).children;

  it("F-08 AC-020 is its own English document with the admin messages", () => {
    expect(isValidElement(html) && html.type).toBe("html");
    expect(propsOf<{ lang: string }>(html).lang).toBe("en");
    expect(isValidElement(body) && body.type).toBe("body");
    expect(isValidElement(provider) && provider.type).toBe(
      NextIntlClientProvider,
    );
    expect(
      propsOf<{ locale: string; messages: unknown }>(provider),
    ).toMatchObject({ locale: "en", messages: adminMessages });
  });

  it("F-08 AC-020 renders its page with no text of its own", () => {
    renderInAdmin(propsOf<{ children: ReactNode }>(provider).children);
    expect(document.getElementById("page")).not.toBeNull();
    expect(writtenInAdminCode()).toEqual([]);
  });

  it("F-08 AC-021 loads the site's fonts, tokens and globals", () => {
    expect(readFileSync("app/admin/layout.tsx", "utf8")).toContain(
      'import "../globals.css";',
    );
    const globals = readFileSync("app/globals.css", "utf8");
    expect(globals).toContain('@import "@fontsource-variable/fraunces";');
    expect(globals).toContain('@import "@fontsource-variable/nunito";');
    expect(globals).toContain('@import "./tokens.css";');
  });

  it("F-08 AC-012 is rendered on every request, never cached", () => {
    expect(layout.dynamic).toBe("force-dynamic");
  });

  it("F-08 AC-012 AC-020 tells search engines to keep out; its title comes from the admin messages", () => {
    expect(layout.metadata.robots).toEqual({ index: false, follow: false });
    expect(layout.metadata.title).toBe(
      admin.get("Admin.Metadata.defaultTitle"),
    );
  });
});
