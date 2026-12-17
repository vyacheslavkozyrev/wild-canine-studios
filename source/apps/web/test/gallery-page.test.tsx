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
  pageTextMissing: false,
  noClosedText: false,
}));

const content = vi.hoisted(() => ({
  ContentReadError: class ContentReadError extends Error {
    constructor(readonly error: { code: string }) {
      super("content read failed");
    }
  },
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
vi.mock("../i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("../app/api/admin/photo-endpoint", () => ({
  photoStores: () => ({ previews: {} }),
}));
vi.mock("../site/content", () => ({
  contentRepositories: () => ({}),
  studioSettings: () => Promise.resolve({ email: "studio@example.com" }),
  ContentReadError: content.ContentReadError,
  pageText: () =>
    view.pageTextMissing
      ? Promise.reject(new content.ContentReadError({ code: "not_found" }))
      : Promise.resolve({
          body: view.noClosedText
            ? {
                en: "# Your gallery\n\nBack up your photos.",
                es: "# Su galería\n\nGuarde sus fotos.",
              }
            : {
                en: "# Your gallery\n\nBack up your photos.\n\n## Closed gallery\n\nRestore for {fee}.",
                es: "# Su galería\n\nGuarde sus fotos.\n\n## Galería cerrada\n\nRestaure por {fee}.",
              },
        }),
}));
vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

beforeEach(() => {
  view.calls = [];
  view.pageTextMissing = false;
  view.noClosedText = false;
});
afterEach(cleanup);

const params = (
  locale: string,
  token = "tok-1",
  page?: string,
  restoring?: string,
) => ({
  params: Promise.resolve({ locale, token }),
  searchParams: Promise.resolve({
    ...(page === undefined ? {} : { page }),
    ...(restoring === undefined ? {} : { restoring }),
  }),
});
const text = (locale: string, key: string) =>
  String(messageAt(locale, `Gallery.${key}`));

async function show(locale: string, result: unknown, restoring?: string) {
  view.result = result;
  renderInLocale(
    locale,
    await GalleryPage(params(locale, "tok-1", undefined, restoring)),
  );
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

  const offer = {
    photosStored: true,
    feeCents: 2000,
    reopenDays: 14,
    storedUntilOn: "Dec 14, 2027",
    canPay: true,
  };

  it("F-18 AC-016 F-21 AC-008 a closed gallery shows the closed page with the close date and no form", async () => {
    await show("en", {
      kind: "closed",
      language: "en",
      closesAt: "2027-03-04T05:59:00.000Z",
      restoring: offer,
    });
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: text("en", "closed.title"),
      }),
    ).toBeTruthy();
    expect(
      screen.getByText("This gallery closed on Mar 3, 2027."),
    ).toBeTruthy();
    expect(screen.getByText("Restore for $20.")).toBeTruthy();
    expect(screen.queryByLabelText(text("en", "form.label"))).toBeNull();
  });

  it("F-21 AC-017 back from Checkout while still closed: the payment is being confirmed, not reopened", async () => {
    await show(
      "en",
      {
        kind: "closed",
        language: "en",
        closesAt: "2027-03-04T05:59:00.000Z",
        restoring: offer,
      },
      "done",
    );
    expect(
      screen.getByText(String(messageAt("en", "Gallery.confirming.banner"))),
    ).toBeTruthy();
    expect(screen.queryByLabelText(text("en", "form.label"))).toBeNull();
    expect(
      screen.queryByRole("button", { name: /Restore the gallery/ }),
    ).toBeNull();
  });

  it("F-21 AC-017 back from Checkout once the webhook reopened the gallery: the password page", async () => {
    await show("en", { kind: "locked" }, "done");
    expect(screen.getByLabelText(text("en", "form.label"))).toBeTruthy();
  });

  it("F-21 AC-018 the cancel return shows the closed page again", async () => {
    await show(
      "en",
      {
        kind: "closed",
        language: "en",
        closesAt: "2027-03-04T05:59:00.000Z",
        restoring: offer,
      },
      "cancelled",
    );
    expect(
      screen.getByRole("button", { name: /Restore the gallery/ }),
    ).toBeTruthy();
  });

  it.each(["bogus", "", "DONE"])(
    "F-21 AC-023 an unknown ?restoring=%j shows the closed page, not the confirming page",
    async (value) => {
      await show(
        "en",
        {
          kind: "closed",
          language: "en",
          closesAt: "2027-03-04T05:59:00.000Z",
          restoring: offer,
        },
        value,
      );
      expect(
        screen.queryByText(
          String(messageAt("en", "Gallery.confirming.banner")),
        ),
      ).toBeNull();
      expect(
        screen.getByRole("button", { name: /Restore the gallery/ }),
      ).toBeTruthy();
    },
  );

  it("F-21 AC-023 ?restoring=done is ignored when the photos are deleted", async () => {
    await show(
      "en",
      {
        kind: "closed",
        language: "en",
        closesAt: "2027-03-04T05:59:00.000Z",
        restoring: { ...offer, photosStored: false },
      },
      "done",
    );
    expect(
      screen.queryByText(String(messageAt("en", "Gallery.confirming.banner"))),
    ).toBeNull();
  });

  it("F-21 AC-011 a closed gallery without the closed text in the database says it is unavailable", async () => {
    view.noClosedText = true;
    await show("en", {
      kind: "closed",
      language: "en",
      closesAt: "2027-03-04T05:59:00.000Z",
      restoring: offer,
    });
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: text("en", "notices.unavailable.title"),
      }),
    ).toBeTruthy();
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
      restoring: offer,
    });
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: text("en", "closed.title"),
      }),
    ).toBeTruthy();
  });

  it("F-18 AC-011 an unknown locale is a not-found page", async () => {
    await expect(GalleryPage(params("fr"))).rejects.toThrow("NOT_FOUND");
  });
});

describe("F-18 the unlocked gallery page", () => {
  const unlocked = {
    kind: "gallery",
    value: {
      firstName: "Sam",
      serviceName: "Standard session",
      photoCount: 25,
      language: "en",
      closesAt: "2027-03-04T05:59:00.000Z",
      closesOn: "x",
      photos: [{ id: "p1", width: 10, height: 10 }],
      total: 30,
      selection: {
        chosenPhotoIds: [],
        selectedCount: 0,
        includedCount: 25,
        extraPhotoCents: 1000,
        missing: 25,
        lines: [],
        payable: "pay",
        balanceCents: 0,
      },
      delivery: {
        delivered: false,
        deliveredPhotoIds: [],
        deliveredCount: 0,
        zipState: "none",
      },
      page: { offset: 0, limit: 24 },
    },
  };

  it.each([
    [undefined, 12],
    ["2", 24],
    ["0", 12],
    ["abc", 12],
    ["1000", 1200],
  ])(
    "F-18 AC-029 ?page=%s asks galleryView for the first %s photos",
    async (page, limit) => {
      view.result = unlocked;
      renderInLocale("en", await GalleryPage(params("en", "tok-1", page)));
      expect(view.calls[0]?.[2]).toEqual({ offset: 0, limit });
    },
  );

  it("F-18 AC-027 shows the back-up advice from the page texts in the page language", async () => {
    view.result = unlocked;
    renderInLocale("es", await GalleryPage(params("es")));
    expect(screen.getByText("Guarde sus fotos.")).toBeTruthy();
  });

  it("F-18 AC-027 a database without the gallery page text still shows the gallery, without advice", async () => {
    view.result = unlocked;
    view.pageTextMissing = true;
    renderInLocale("en", await GalleryPage(params("en")));
    expect(screen.getByText("Sam’s gallery")).toBeTruthy();
    expect(screen.queryByText("Back up your photos.")).toBeNull();
  });
});
