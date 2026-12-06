import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Session } from "next-auth";
import { getServerSession } from "next-auth/next";
import { signIn } from "next-auth/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as signInModule from "../app/admin/sign-in/page";
import SignInPage from "../app/admin/sign-in/page";
import { NotConfigured } from "../components/admin/not-configured";
import { SIGNED_OUT_PATH } from "../auth/paths";
import { signInNotice } from "../components/admin/sign-in/sign-in-notice";
import { ADMIN_LOCALE, adminMessages } from "../i18n/admin";

// The admin sign-in page and the not-set-up page (F-08 screens 01, 02, 21).

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next-auth/react", () => ({ signIn: vi.fn() }));

const readSession = vi.mocked(getServerSession);
const startSignIn = vi.mocked(signIn);

// Fixed values that look like secrets and addresses, so a test can see that
// none is shown or logged.
const env = {
  ADMIN_EMAIL: "owner@example.com",
  AUTH_SECRET: "secret-value-for-tests-only-0123456789",
  AUTH_GOOGLE_ID: "google-client-id-value",
  AUTH_GOOGLE_SECRET: "google-client-secret-value",
  AUTH_URL: "https://wildcaninestudios.com",
};
const refusedEmail = "someone.else@example.com";

const texts = adminMessages.Admin;

beforeEach(() => {
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  // The guard writes NEXTAUTH_URL; undone after each test.
  vi.stubEnv("NEXTAUTH_URL", undefined);
  readSession.mockResolvedValue(null);
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  readSession.mockReset();
  startSignIn.mockReset();
});

function session(email: string): Session {
  return { user: { email, name: "Studio Owner" }, expires: "2027-01-01" };
}

async function openPage(params: Record<string, string | string[]> = {}) {
  return SignInPage({ searchParams: Promise.resolve(params) });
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

function captureLog() {
  const lines: string[] = [];
  const write = (...args: unknown[]) => {
    lines.push(args.map(String).join(" "));
  };
  vi.spyOn(console, "error").mockImplementation(write);
  vi.spyOn(console, "warn").mockImplementation(write);
  vi.spyOn(console, "log").mockImplementation(write);
  return lines;
}

/** Every text node of the page, trimmed. */
function shownTexts(): string[] {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const shown: string[] = [];
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const text = node.textContent?.trim() ?? "";
    if (text !== "") shown.push(text);
  }
  return shown;
}

describe("F-08 AC-001 the sign-in page", () => {
  it("F-08 AC-001 AC-020 shows the studio's name, the heading and one Google button, only admin texts, no email or password field", async () => {
    renderInAdmin(await openPage());
    expect(shownTexts()).toEqual([
      texts.Brand.name,
      texts.SignIn.title,
      texts.SignIn.intro,
      texts.SignIn.button,
    ]);
    expect(
      screen.getByRole("heading", { level: 1, name: texts.SignIn.title }),
    ).toBeDefined();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(document.querySelectorAll("input, form, textarea")).toHaveLength(0);
    // The mark is decoration beside the studio's name.
    expect(document.querySelector("img")?.getAttribute("alt")).toBe("");
  });

  it.each([
    [{}, "/admin"],
    [{ returnTo: "/admin/content" }, "/admin/content"],
    [{ returnTo: "//evil.example" }, "/admin"],
  ])(
    "F-08 AC-001 AC-004 the button with %j starts Auth.js's Google sign-in, back to %s",
    async (params, target) => {
      renderInAdmin(await openPage(params));
      fireEvent.click(
        screen.getByRole("button", { name: texts.SignIn.button }),
      );
      expect(startSignIn).toHaveBeenCalledWith("google", {
        callbackUrl: target,
      });
    },
  );

  it.each([
    [{}, "/admin"],
    [{ returnTo: "/admin/content/studio" }, "/admin/content/studio"],
    [{ returnTo: ["/admin/reviews", "/admin/content"] }, "/admin/reviews"],
    [{ returnTo: "https://evil.example" }, "/admin"],
    [{ returnTo: "/admin/sign-in" }, "/admin"],
  ])(
    "F-08 AC-001 AC-004 a signed-in admin with %j goes on to %s",
    async (params, target) => {
      readSession.mockResolvedValue(session("Owner@Example.com"));
      expect(await redirectTarget(openPage(params))).toBe(target);
    },
  );

  it("F-08 AC-012 sets no rendering mode of its own: the admin layout's, never cached", () => {
    expect(signInModule).not.toHaveProperty("dynamic");
    expect(signInModule).not.toHaveProperty("revalidate");
    expect(signInModule).not.toHaveProperty("generateStaticParams");
  });

  it("F-08 AC-020 its title comes from the admin messages", () => {
    expect(signInModule.metadata.title).toBe(
      `${texts.SignIn.title} — Admin — Wild Canine Studios`,
    );
  });
});

describe("F-08 AC-003 AC-015 the message of the sign-in page", () => {
  it.each([
    [undefined, undefined, null],
    ["", undefined, null],
    ["refused", undefined, "refused"],
    ["AccessDenied", undefined, "refused"],
    ["OAuthCallback", undefined, "failed"],
    ["anything", undefined, "failed"],
    [undefined, "signed-out", "signedOut"],
    [undefined, "other", null],
    ["refused", "signed-out", "refused"],
  ] as const)(
    "F-08 AC-003 AC-015 error %j and status %j show %j",
    (error, status, notice) => {
      expect(signInNotice(error, status)).toBe(notice);
    },
  );

  it("F-08 AC-015 Sign out lands on the sign-in page, which says You're signed out.", async () => {
    const url = new URL(SIGNED_OUT_PATH, env.AUTH_URL);
    expect(url.pathname).toBe("/admin/sign-in");
    renderInAdmin(await openPage(Object.fromEntries(url.searchParams)));
    expect(screen.getByRole("status").textContent).toBe(texts.SignIn.signedOut);
    expect(screen.getByRole("button")).toBeDefined();
  });

  it("F-08 AC-003 a refused account sees the refusal and the button again, never an address", async () => {
    renderInAdmin(await openPage({ error: "refused" }));
    expect(screen.getByRole("alert").textContent).toBe(texts.SignIn.refused);
    expect(
      screen.getByRole("button", { name: texts.SignIn.button }),
    ).toBeDefined();
    const page = document.body.innerHTML.toLowerCase();
    expect(page).not.toContain(env.ADMIN_EMAIL);
    expect(page).not.toContain(refusedEmail);
    expect(page).not.toContain("@");
  });

  it.each(["OAuthCallback", "OAuthSignin"])(
    "F-08 AC-003 a failed or cancelled sign-in (%s) says Sign-in didn't finish",
    async (error) => {
      renderInAdmin(await openPage({ error }));
      expect(screen.getByRole("alert").textContent).toBe(texts.SignIn.failed);
      expect(screen.queryByText(texts.SignIn.refused)).toBeNull();
    },
  );
});

describe("F-08 AC-005 the not-set-up page", () => {
  it.each([
    "ADMIN_EMAIL",
    "AUTH_SECRET",
    "AUTH_GOOGLE_ID",
    "AUTH_GOOGLE_SECRET",
  ])(
    "F-08 AC-005 without %s the sign-in page is the not-set-up page, and the log names the variable only",
    async (variable) => {
      const log = captureLog();
      vi.stubEnv(variable, undefined);
      renderInAdmin(await openPage({ error: "refused" }));
      expect(
        screen.getByRole("heading", {
          level: 1,
          name: texts.NotConfigured.title,
        }),
      ).toBeDefined();
      expect(screen.queryByRole("button")).toBeNull();
      expect(readSession).not.toHaveBeenCalled();
      expect(log).toEqual([
        `admin sign-in not configured: ${variable} missing`,
      ]);
      const page = document.body.innerHTML;
      expect(page).not.toContain(variable);
      for (const value of Object.values(env)) {
        expect(page).not.toContain(value);
      }
    },
  );

  it("F-08 AC-005 AC-020 shows only the admin texts of screen 21, with View site to the public site", () => {
    renderInAdmin(<NotConfigured />);
    expect(shownTexts()).toEqual([
      texts.NotConfigured.title,
      texts.NotConfigured.text,
      texts.NotConfigured.publicSite,
      texts.NotConfigured.viewSite,
    ]);
    expect(
      screen
        .getByRole("link", { name: texts.NotConfigured.viewSite })
        .getAttribute("href"),
    ).toBe("/");
    expect(screen.queryByRole("button")).toBeNull();
  });
});
