import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import type { Session } from "next-auth";
import { getServerSession } from "next-auth/next";
import { signOut } from "next-auth/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  adminSections,
  currentSection,
  sectionMessageKey,
} from "../admin/sections";
import FrameLayout from "../app/admin/(frame)/layout";
import { ADMIN_LOCALE, adminMessages, adminTranslator } from "../i18n/admin";

// The admin frame (F-08 screen 03): the one list of sections, the top bar,
// the side navigation and "Sign out".

const navigation = vi.hoisted(() => ({ pathname: "/admin" }));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => navigation.pathname,
}));
vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
// The path and query the proxy hands to the frame layout (AC-004).
const request = vi.hoisted(() => ({ asked: null as string | null }));
vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers(
      request.asked === null ? {} : { "x-admin-path": request.asked },
    ),
}));
vi.mock("next-auth/react", () => ({ signOut: vi.fn() }));

const readSession = vi.mocked(getServerSession);
const endSession = vi.mocked(signOut);

const env = {
  ADMIN_EMAIL: "owner@example.com",
  AUTH_SECRET: "secret-value-for-tests-only-0123456789",
  AUTH_GOOGLE_ID: "google-client-id-value",
  AUTH_GOOGLE_SECRET: "google-client-secret-value",
  AUTH_URL: "https://wildcaninestudios.com",
};

const texts = adminMessages.Admin;
const t = adminTranslator();
const sectionNames = adminSections.map((section) =>
  t(sectionMessageKey(section.id)),
);

beforeEach(() => {
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  // The guard writes NEXTAUTH_URL; undone after each test.
  vi.stubEnv("NEXTAUTH_URL", undefined);
  navigation.pathname = "/admin";
  request.asked = null;
  readSession.mockResolvedValue(session(env.ADMIN_EMAIL, "Timofey"));
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  readSession.mockReset();
  endSession.mockReset();
});

function session(email: string, name: string | null): Session {
  return { user: { email, name }, expires: "2027-01-01" };
}

async function openFrame() {
  return FrameLayout({ children: <p id="page" /> });
}

function renderInAdmin(ui: ReactNode) {
  return render(
    <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
      {ui}
    </NextIntlClientProvider>,
  );
}

/** The URL of the error `redirect()` throws. */
async function redirectTarget(run: Promise<unknown>): Promise<string> {
  const error: unknown = await run.then(
    () => null,
    (thrown: unknown) => thrown,
  );
  const digest =
    typeof error === "object" && error !== null && "digest" in error
      ? String(error.digest)
      : "";
  expect(digest.startsWith("NEXT_REDIRECT;")).toBe(true);
  return digest.split(";")[2] ?? "";
}

function navigationLinks() {
  const nav = screen.getByRole("navigation", {
    name: texts.Frame.navigationLabel,
  });
  return within(nav).getAllByRole("link");
}

describe("F-08 AC-019 the one list of sections", () => {
  it("F-08 AC-016 AC-019 holds the nine sections in the navigation's order", () => {
    expect(sectionNames).toEqual([
      "Dashboard",
      "Requests",
      "Sessions",
      "Holiday dates",
      "Portfolio",
      "Services",
      "Referrals",
      "Reviews",
      "Content",
    ]);
  });

  it("F-08 AC-019 gives each section its own path under /admin", () => {
    const paths = adminSections.map((section) => section.path);
    expect(new Set(paths).size).toBe(paths.length);
    for (const path of paths) expect(path).toMatch(/^\/admin(\/[a-z-]+)?$/);
  });

  it.each(adminSections.map((section) => section.id))(
    "F-08 AC-019 AC-020 the message key of %s exists in admin.en.json",
    (id) => {
      expect(t.has(sectionMessageKey(id))).toBe(true);
    },
  );

  it.each([
    ["/admin", "dashboard"],
    ["/admin/", "dashboard"],
    ["/admin/requests", "requests"],
    ["/admin/content", "content"],
    ["/admin/content/policies/privacy", "content"],
    ["/admin/contents", null],
    ["/admin/sign-in", null],
    ["/", null],
  ])("F-08 AC-016 the section of %s is %s", (path, id) => {
    expect(currentSection(path)).toBe(id);
  });
});

describe("F-08 AC-016 the admin frame", () => {
  it("F-08 AC-016 AC-020 shows the mark, Admin, View site, the Google name (never the email) and Sign out, the nine sections and the page", async () => {
    renderInAdmin(await openFrame());
    const banner = screen.getByRole("banner");
    expect(within(banner).getByText(texts.Brand.logoName)).toBeDefined();
    expect(within(banner).getByText(texts.Brand.tag)).toBeDefined();
    expect(
      within(banner)
        .getByRole("link", { name: texts.Frame.viewSite })
        .getAttribute("href"),
    ).toBe("/");
    expect(within(banner).getByText("Timofey")).toBeDefined();
    expect(
      within(banner).getByText(t("Frame.signedInAs", { name: "Timofey" })),
    ).toBeDefined();
    expect(
      within(banner).getByRole("button", { name: texts.Frame.signOut }),
    ).toBeDefined();
    expect(navigationLinks().map((link) => link.textContent)).toEqual(
      sectionNames,
    );
    expect(navigationLinks().map((link) => link.getAttribute("href"))).toEqual(
      adminSections.map((section) => section.path),
    );
    expect(screen.getByRole("main").querySelector("#page")).not.toBeNull();
    expect(document.body.innerHTML).not.toContain(env.ADMIN_EMAIL);
  });

  it("F-08 AC-016 leaves the name out when the Google account has none", async () => {
    readSession.mockResolvedValue(session(env.ADMIN_EMAIL, null));
    renderInAdmin(await openFrame());
    expect(screen.getByRole("banner").textContent).toBe(
      [
        texts.Brand.logoName,
        texts.Brand.tag,
        texts.Frame.viewSite,
        texts.Frame.signOut,
        texts.Frame.menu,
      ].join(""),
    );
  });

  it.each([
    ["/admin", "Dashboard"],
    ["/admin/reviews", "Reviews"],
    ["/admin/content/studio", "Content"],
  ])(
    "F-08 AC-016 on %s marks %s, and only it, as the current section",
    async (path, name) => {
      navigation.pathname = path;
      renderInAdmin(await openFrame());
      const current = navigationLinks().filter(
        (link) => link.getAttribute("aria-current") === "page",
      );
      expect(current.map((link) => link.textContent)).toEqual([name]);
    },
  );
});

describe("F-08 AC-015 Sign out", () => {
  it("F-08 AC-015 ends the session and lands on the signed-out sign-in page", async () => {
    renderInAdmin(await openFrame());
    fireEvent.click(screen.getByRole("button", { name: texts.Frame.signOut }));
    expect(endSession).toHaveBeenCalledWith({
      callbackUrl: "/admin/sign-in?status=signed-out",
    });
  });
});

describe("F-08 the frame shows only for the admin session", () => {
  it("F-08 AC-005 shows the not-set-up page instead of the frame and the page", async () => {
    vi.stubEnv("AUTH_GOOGLE_SECRET", undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    renderInAdmin(await openFrame());
    expect(
      screen.getByRole("heading", { name: texts.NotConfigured.title }),
    ).toBeDefined();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(document.getElementById("page")).toBeNull();
  });

  it.each([
    ["AC-008 no session", null],
    ["AC-010 a session of another address", session("x@example.com", "X")],
  ])("F-08 %s is sent to sign in, rendering nothing", async (_case, found) => {
    readSession.mockResolvedValue(found);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(await redirectTarget(openFrame())).toBe(
      "/admin/sign-in?returnTo=%2Fadmin",
    );
  });

  it.each([
    ["/admin/portfolio", "%2Fadmin%2Fportfolio"],
    ["/admin/content?tab=pages", "%2Fadmin%2Fcontent%3Ftab%3Dpages"],
    ["//elsewhere.example/admin", "%2Fadmin"],
    ["/services", "%2Fadmin"],
    ["/admin/sign-in", "%2Fadmin"],
  ])(
    "F-08 AC-004 AC-008 keeps the asked-for %s as the return-to value only when it is an admin page",
    async (asked, returnTo) => {
      request.asked = asked;
      readSession.mockResolvedValue(null);
      expect(await redirectTarget(openFrame())).toBe(
        `/admin/sign-in?returnTo=${returnTo}`,
      );
    },
  );
});
