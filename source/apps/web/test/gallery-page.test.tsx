import { cleanup, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import GalleryPage, {
  dynamic,
  generateMetadata,
} from "../app/[locale]/gallery/[token]/page";
import { messageAt, renderInLocale } from "./intl-helpers";

// The client's gallery page before it opens (F-18 screens 08, 11, 12; AC-011, AC-012,
// AC-016, AC-018): the page reads through `galleryView` only and answers in the language
// of its address, so the language switch keeps the link token and the unlock cookie.

const view = vi.hoisted(() => ({
  result: undefined as unknown,
  calls: [] as unknown[][],
}));

vi.mock("@wcs/server", async (original) => ({
  ...(await original<typeof import("@wcs/server")>()),
  galleryView: (...args: unknown[]) => {
    view.calls.push(args);
    return Promise.resolve(view.result);
  },
}));
vi.mock("next/headers", () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) =>
        name === "wcs_gallery" ? { value: "cookie-value" } : undefined,
    }),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("../app/api/admin/photo-endpoint", () => ({
  photoStores: () => ({ previews: {} }),
}));
vi.mock("../site/content", () => ({
  contentRepositories: () => ({}),
  studioSettings: () => Promise.resolve({ email: "studio@example.com" }),
}));
vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

beforeEach(() => {
  view.calls = [];
});
afterEach(cleanup);

const params = (locale: string, token = "tok-1") => ({
  params: Promise.resolve({ locale, token }),
});
const text = (locale: string, key: string) =>
  String(messageAt(locale, `Gallery.${key}`));

async function show(locale: string, result: unknown) {
  view.result = result;
  renderInLocale(locale, await GalleryPage(params(locale)));
}

describe("F-18 the gallery page", () => {
  it("F-18 AC-011 is dynamic and never indexed or forwarded", async () => {
    expect(dynamic).toBe("force-dynamic");
    const metadata = await generateMetadata(params("en"));
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.referrer).toBe("no-referrer");
  });

  it("F-18 AC-011 reads through galleryView with the unlock cookie of the request", async () => {
    await show("en", { kind: "locked" });
    expect(view.calls[0]?.[0]).toBe("tok-1");
    expect(view.calls[0]?.[1]).toBe("cookie-value");
  });

  it.each(["en", "es"] as const)(
    "F-18 AC-013 %s a locked gallery shows the password form",
    async (locale) => {
      await show(locale, { kind: "locked" });
      expect(
        screen.getByRole("heading", {
          level: 1,
          name: text(locale, "form.title"),
        }),
      ).toBeTruthy();
      expect(screen.getByLabelText(text(locale, "form.label"))).toBeTruthy();
      expect(
        screen.getByRole("button", { name: text(locale, "form.submit") }),
      ).toBeTruthy();
    },
  );

  it("F-18 AC-017 the form shows nothing of the client or the booking", async () => {
    await show("en", { kind: "locked" });
    expect(document.body.textContent).not.toMatch(/tok-1/);
  });

  it.each(["en", "es"] as const)(
    "F-18 AC-012 %s an unknown link shows the generic notice with the studio email",
    async (locale) => {
      await show(locale, { kind: "unknown_link" });
      expect(
        screen.getByRole("heading", {
          level: 1,
          name: text(locale, "notices.unknown_link.title"),
        }),
      ).toBeTruthy();
      expect(
        screen
          .getByRole("link", { name: "studio@example.com" })
          .getAttribute("href"),
      ).toBe("mailto:studio@example.com");
      expect(screen.queryByLabelText(text(locale, "form.label"))).toBeNull();
    },
  );

  it("F-18 AC-016 a closed gallery shows the notice with the close date and no form", async () => {
    await show("en", {
      kind: "closed",
      language: "en",
      closesAt: "2027-03-04T05:59:00.000Z",
    });
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: text("en", "notices.closed.title"),
      }),
    ).toBeTruthy();
    expect(
      screen.getByText("Your gallery closed on Mar 3, 2027."),
    ).toBeTruthy();
    expect(screen.queryByLabelText(text("en", "form.label"))).toBeNull();
  });

  it("F-18 AC-016 an unavailable read shows the try-again notice", async () => {
    await show("en", { kind: "unavailable" });
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: text("en", "notices.unavailable.title"),
      }),
    ).toBeTruthy();
  });

  it.each(["en", "es"] as const)(
    "F-18 AC-018 a %s page answers in its own language and does not redirect to the booking's",
    async (locale) => {
      view.result = { kind: "locked" };
      await show(locale, view.result);
      expect(
        screen.getByRole("heading", {
          level: 1,
          name: text(locale, "form.title"),
        }),
      ).toBeTruthy();
    },
  );

  it("F-18 AC-018 a closed gallery of a Spanish booking is shown in the language of the address", async () => {
    await show("en", {
      kind: "closed",
      language: "es",
      closesAt: "2027-03-04T05:59:00.000Z",
    });
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: text("en", "notices.closed.title"),
      }),
    ).toBeTruthy();
  });

  it("F-18 AC-011 an unknown locale is a not-found page", async () => {
    await expect(GalleryPage(params("fr"))).rejects.toThrow("NOT_FOUND");
  });
});
