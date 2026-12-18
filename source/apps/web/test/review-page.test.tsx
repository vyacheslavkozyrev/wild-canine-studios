import { cleanup, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ReviewPage, {
  dynamic,
  generateMetadata,
} from "../app/[locale]/review/[token]/page";
import { messageAt, renderInLocale } from "./intl-helpers";

// The client's review page, non-form states (F-22 screens 04 to 06; AC-009, AC-010,
// AC-011, AC-013): it reads through `readReviewForm` only, answers in the language of its
// address and shows one neutral page for every link that is not valid.

const read = vi.hoisted(() => ({
  result: undefined as unknown,
  calls: [] as unknown[][],
  noEmail: false,
}));

vi.mock("@wcs/server", async (original) => ({
  ...(await original<typeof import("@wcs/server")>()),
  readReviewForm: (...args: unknown[]) => {
    read.calls.push(args);
    return Promise.resolve(read.result);
  },
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("../i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("../site/content", () => ({
  contentRepositories: () => ({}),
  studioSettings: () =>
    read.noEmail
      ? Promise.reject(new Error("unreadable"))
      : Promise.resolve({ email: "studio@example.com" }),
}));
vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

beforeEach(() => {
  read.calls = [];
  read.noEmail = false;
});
afterEach(cleanup);

const params = (locale: string, token = "tok-1") => ({
  params: Promise.resolve({ locale, token }),
});
const text = (locale: string, key: string) =>
  String(messageAt(locale, `Review.notices.${key}`));

async function show(locale: string, result: unknown) {
  read.result = result;
  renderInLocale(locale, await ReviewPage(params(locale)));
}

describe("F-22 the review page", () => {
  it("F-22 AC-009 is dynamic and never indexed or forwarded", async () => {
    expect(dynamic).toBe("force-dynamic");
    const metadata = await generateMetadata(params("en"));
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.referrer).toBe("no-referrer");
  });

  it("F-22 AC-009 reads through readReviewForm with the token of the address", async () => {
    await show("en", { ok: true, value: { kind: "invalid" } });
    expect(read.calls[0]?.[0]).toBe("tok-1");
  });

  it("F-22 AC-009 an unknown locale is not found", async () => {
    read.result = { ok: true, value: { kind: "invalid" } };
    await expect(ReviewPage(params("fr"))).rejects.toThrow("NOT_FOUND");
  });

  it.each(["en", "es"] as const)(
    "F-22 AC-009 %s an invalid link shows the neutral page with the studio email and the home link",
    async (locale) => {
      await show(locale, { ok: true, value: { kind: "invalid" } });
      expect(
        screen.getByRole("heading", {
          level: 1,
          name: text(locale, "invalid.title"),
        }),
      ).toBeTruthy();
      expect(document.body.textContent).toContain("studio@example.com");
      expect(
        screen
          .getByRole("link", { name: text(locale, "homeLink") })
          .getAttribute("href"),
      ).toBe("/");
    },
  );

  it("F-22 AC-009 the invalid page leaves the address out when the settings cannot be read", async () => {
    read.noEmail = true;
    await show("en", { ok: true, value: { kind: "invalid" } });
    expect(document.body.textContent).not.toContain("@");
    expect(screen.getByText(text("en", "invalid.textNoEmail"))).toBeTruthy();
  });

  it.each(["en", "es"] as const)(
    "F-22 AC-010 %s a closed gallery shows the notice and no form",
    async (locale) => {
      await show(locale, {
        ok: true,
        value: { kind: "closed", language: locale },
      });
      expect(
        screen.getByRole("heading", {
          level: 1,
          name: text(locale, "closed.title"),
        }),
      ).toBeTruthy();
      expect(screen.getByText(text(locale, "closed.text"))).toBeTruthy();
      expect(document.querySelector("form, textarea")).toBeNull();
    },
  );

  it.each(["en", "es"] as const)(
    "F-22 AC-011 %s a received review shows the thank-you page with its two links",
    async (locale) => {
      await show(locale, {
        ok: true,
        value: { kind: "received", language: locale },
      });
      expect(
        screen.getByRole("heading", {
          level: 1,
          name: text(locale, "received.title"),
        }),
      ).toBeTruthy();
      expect(
        screen
          .getByRole("link", { name: text(locale, "received.reviewsLink") })
          .getAttribute("href"),
      ).toBe("/reviews");
      expect(
        screen
          .getByRole("link", { name: text(locale, "received.policyLink") })
          .getAttribute("href"),
      ).toBe("/policies/reviews");
    },
  );

  it("F-22 AC-013 an open link renders the form with the signed timestamp", async () => {
    await show("en", {
      ok: true,
      value: { kind: "open", language: "en", formOpened: "stamp" },
    });
    expect(
      document.querySelector("input[name='formOpened'][value='stamp']"),
    ).not.toBeNull();
  });

  it("F-22 AC-009 a read that fails shows the try-again page", async () => {
    await show("en", { ok: false, error: { code: "unavailable" } });
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: text("en", "unavailable.title"),
      }),
    ).toBeTruthy();
  });
});
