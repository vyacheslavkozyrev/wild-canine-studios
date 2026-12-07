import { readFileSync } from "node:fs";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { adminSections, sectionMessageKey } from "../admin/sections";
import { AdminFrame } from "../components/admin/frame/admin-frame";
import styles from "../components/admin/frame/admin-frame.module.css";
import { adminNavigationId } from "../components/admin/frame/admin-nav";
import { ADMIN_LOCALE, adminMessages, adminTranslator } from "../i18n/admin";

// The phone menu of the admin frame (F-08 screens 04, 05).

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => "/admin/content",
}));
vi.mock("next-auth/react", () => ({ signOut: vi.fn() }));

afterEach(cleanup);

const texts = adminMessages.Admin.Frame;
const t = adminTranslator();
const sectionNames = adminSections.map((section) =>
  t(sectionMessageKey(section.id)),
);

function renderFrame() {
  return render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      <AdminFrame name="Timofey">
        <p id="page" />
      </AdminFrame>
    </NextIntlClientProvider>,
  );
}

function menuButton(): HTMLElement {
  return screen.getByRole("button", { expanded: false, name: texts.menu });
}

function openMenu(): HTMLElement {
  const button = menuButton();
  fireEvent.click(button);
  return button;
}

/** A class of the frame's CSS Module (stable names under Vitest). */
function className(
  key: "open" | "backdrop" | "menuAccount" | "account",
): string {
  const name = styles[key];
  if (name === undefined) throw new Error(`No class ${key}`);
  return name;
}

function panel(): HTMLElement {
  const nav = document.getElementById(adminNavigationId);
  if (nav?.parentElement == null) throw new Error("No navigation panel");
  return nav.parentElement;
}

function isOpen(): boolean {
  return panel().classList.contains(className("open"));
}

function backdrop(container: HTMLElement): Element | null {
  return container.querySelector(`.${className("backdrop")}`);
}

function menuAccount(): HTMLElement {
  const account = panel().querySelector(`.${className("menuAccount")}`);
  if (!(account instanceof HTMLElement)) throw new Error("No menu account");
  return account;
}

describe("F-08 AC-017 the phone menu", () => {
  it("F-08 AC-017 the Menu button in the top bar starts closed and controls the navigation", () => {
    const { container } = renderFrame();
    const button = menuButton();
    expect(button.getAttribute("type")).toBe("button");
    expect(button.closest("header")).not.toBeNull();
    expect(button.getAttribute("aria-controls")).toBe(adminNavigationId);
    expect(
      screen.getByRole("navigation", { name: texts.navigationLabel }).id,
    ).toBe(adminNavigationId);
    expect(isOpen()).toBe(false);
    expect(backdrop(container)).toBeNull();
  });

  it("F-08 AC-017 AC-015 AC-016 opening shows Close, the nine sections, View site, the name and Sign out, with the page dimmed", () => {
    const { container } = renderFrame();
    const button = openMenu();
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(button.textContent).toBe(texts.close);
    expect(isOpen()).toBe(true);
    expect(backdrop(container)).not.toBeNull();
    const nav = screen.getByRole("navigation", {
      name: texts.navigationLabel,
    });
    expect(
      within(nav)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(sectionNames);
    const account = within(menuAccount());
    expect(
      account.getByRole("link", { name: texts.viewSite }).getAttribute("href"),
    ).toBe("/");
    expect(
      account.getByText(t("Frame.signedInAs", { name: "Timofey" })),
    ).toBeDefined();
    expect(account.getByRole("button", { name: texts.signOut })).toBeDefined();
  });

  it("F-08 AC-017 Close closes the menu again", () => {
    const { container } = renderFrame();
    const button = openMenu();
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.textContent).toBe(texts.menu);
    expect(isOpen()).toBe(false);
    expect(backdrop(container)).toBeNull();
  });

  it.each([
    ["Escape", () => fireEvent.keyDown(document, { key: "Escape" })],
    [
      "choosing a section",
      () =>
        fireEvent.click(screen.getByRole("link", { name: sectionNames[1] })),
    ],
    [
      "choosing View site",
      () =>
        fireEvent.click(
          within(menuAccount()).getByRole("link", { name: texts.viewSite }),
        ),
    ],
    [
      "a tap on the dimmed page",
      () => {
        const dimmed = document.querySelector(`.${className("backdrop")}`);
        if (dimmed === null) throw new Error("No dimmed page");
        fireEvent.click(dimmed);
      },
    ],
  ])(
    "F-08 AC-017 %s closes the menu and returns focus to the button",
    (_case, close) => {
      const { container } = renderFrame();
      const button = openMenu();
      close();
      expect(button.getAttribute("aria-expanded")).toBe("false");
      expect(isOpen()).toBe(false);
      expect(backdrop(container)).toBeNull();
      expect(document.activeElement).toBe(button);
    },
  );

  it("F-08 AC-017 another key leaves the menu open", () => {
    renderFrame();
    openMenu();
    fireEvent.keyDown(document, { key: "Enter" });
    expect(isOpen()).toBe(true);
  });

  it("F-08 AC-017 the keyboard order of the open menu follows reading order: Close, the sections, View site, Sign out (the top bar's account is shown from 1024 px only)", () => {
    renderFrame();
    openMenu();
    const order = [
      ...document.querySelectorAll<HTMLElement>("a, button"),
    ].filter((element) => element.closest(`.${className("account")}`) === null);
    expect(order.map((element) => element.textContent)).toEqual([
      texts.close,
      ...sectionNames,
      texts.viewSite,
      texts.signOut,
    ]);
  });
});

describe("F-08 AC-017 AC-022 the menu's layout", () => {
  const css = readFileSync("components/admin/frame/admin-frame.module.css", {
    encoding: "utf8",
  });
  const desktop = css.slice(css.indexOf("@media (min-width: 1024px)"));

  it("F-08 AC-017 hides the button, the phone account and the dimmed page from 1024 px and always shows the navigation", () => {
    expect(desktop).toMatch(
      /\.panel,\s*\.panel\.open\s*\{\s*display: contents;/,
    );
    expect(desktop).toMatch(
      /\.menuButton,\s*\.menuAccount,\s*\.backdrop\s*\{\s*display: none;/,
    );
  });

  it("F-08 AC-022 the Menu button is the 76 × 44 px touch target of screen 04", () => {
    const rule = /\.menuButton \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toContain("width: 76px;");
    expect(rule).toContain("height: 44px;");
  });

  it("F-08 AC-022 the frame takes the window's height from 1024 px, in dvh with a vh fallback", () => {
    const frame = /\.frame \{([^}]*)\}/.exec(desktop)?.[1] ?? "";
    expect(frame).toMatch(/min-height: 100vh;\s*min-height: 100dvh;/);
    expect(frame).toContain("grid-template-rows: auto 1fr;");
    expect(frame).not.toMatch(/(?<!min-)height:/);
  });

  it("F-08 AC-022 places the top bar in the first row and the navigation and the page in the second", () => {
    const rule = (name: string) =>
      new RegExp(`\\.${name} \\{([^}]*)\\}`).exec(desktop)?.[1] ?? "";
    expect(rule("topBar")).toContain("grid-row: 1;");
    expect(rule("nav")).toContain("grid-row: 2;");
    expect(rule("content")).toContain("grid-row: 2;");
  });

  it("F-08 AC-022 the notice of a section not built yet keeps its own height, not the content area's (screen 06)", () => {
    const dashboard = readFileSync(
      "components/admin/dashboard/dashboard.module.css",
      { encoding: "utf8" },
    );
    const rules = [...dashboard.matchAll(/([^{}]+)\{([^}]*)\}/g)];
    const notice = rules.filter(([, selector]) =>
      /\.notice\b/.test(selector ?? ""),
    );
    expect(notice.length).toBeGreaterThan(0);
    for (const [, , body] of notice) {
      expect(body).not.toMatch(/(?<!-)height:\s*100%/);
    }
    const card = /\n\.card \{([^}]*)\}/.exec(dashboard)?.[1] ?? "";
    expect(card).toContain("height: 100%;");
  });

  it("F-08 AC-017 keeps the brand's focus outline: no rule removes it", () => {
    expect(css).not.toMatch(/outline:\s*(none|0)/);
    const globals = readFileSync("app/globals.css", { encoding: "utf8" });
    expect(globals).toMatch(
      /:focus-visible \{\s*outline: 3px solid var\(--amber\);/,
    );
  });
});
