import { describe, expect, it, vi } from "vitest";
import { pageAlternates, pageMetadata, siteUrl } from "../site/metadata";
import {
  homePage,
  navigationPages,
  pageById,
  sitePages,
  type PageId,
} from "../site/pages";
import { messageAt } from "./intl-helpers";

vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

describe("F-05 page list (D1)", () => {
  it("F-05 AC-024 lists the home page, the six navigation pages, the booking page and the eight policies", () => {
    expect(sitePages.map((page) => page.path)).toEqual([
      "/",
      "/portfolio",
      "/services",
      "/about",
      "/reviews",
      "/faq",
      "/contact",
      "/book",
      "/policies/booking",
      "/policies/rules",
      "/policies/liability",
      "/policies/release",
      "/policies/gallery",
      "/policies/reviews",
      "/policies/terms",
      "/policies/privacy",
    ]);
    expect(new Set(sitePages.map((page) => page.id)).size).toBe(16);
  });

  it("F-05 AC-024 marks only Portfolio to Contact as navigation pages, in order", () => {
    expect(navigationPages.map((page) => page.id)).toEqual([
      "portfolio",
      "services",
      "about",
      "reviews",
      "faq",
      "contact",
    ]);
    expect(
      sitePages.filter((page) => page.navigation).map((page) => page.id),
    ).toEqual(navigationPages.map((page) => page.id));
  });

  it.each(["en", "es"])(
    "F-05 AC-024 every page has a name in the %s message file",
    (locale) => {
      for (const page of sitePages) {
        const name = messageAt(locale, page.messageKey);
        expect(typeof name === "string" && name !== "", page.messageKey).toBe(
          true,
        );
      }
    },
  );

  it("finds a page by its id and rejects an unknown one", () => {
    expect(pageById("policies/privacy").path).toBe("/policies/privacy");
    expect(() => pageById("unknown" as PageId)).toThrow(/Unknown page/);
  });
});

describe("F-05 page metadata", () => {
  it.each<[PageId, string, string]>([
    ["home", "en", "Wild Canine Studios"],
    ["home", "es", "Wild Canine Studios"],
    ["services", "en", "Services — Wild Canine Studios"],
    ["services", "es", "Servicios — Wild Canine Studios"],
    ["faq", "es", "Preguntas frecuentes — Wild Canine Studios"],
    ["book", "en", "Book a session — Wild Canine Studios"],
    ["book", "es", "Reservar sesión — Wild Canine Studios"],
    ["policies/privacy", "en", "Privacy policy — Wild Canine Studios"],
    ["policies/privacy", "es", "Política de privacidad — Wild Canine Studios"],
  ])("F-05 AC-024 titles %s in %s as %j", async (id, locale, title) => {
    const metadata = await pageMetadata(pageById(id), locale);
    expect(metadata.title).toBe(title);
  });

  it.each(["en", "es"])(
    'F-05 AC-024 titles every page other than home "<page name> — Wild Canine Studios" in %s',
    async (locale) => {
      for (const page of sitePages.filter((p) => p.id !== "home")) {
        const metadata = await pageMetadata(page, locale);
        expect(metadata.title).toBe(
          `${String(messageAt(locale, page.messageKey))} — Wild Canine Studios`,
        );
      }
    },
  );

  it.each<[PageId, string, string]>([
    [
      "home",
      "https://wildcaninestudios.com/",
      "https://wildcaninestudios.com/es",
    ],
    [
      "services",
      "https://wildcaninestudios.com/services",
      "https://wildcaninestudios.com/es/services",
    ],
    [
      "policies/privacy",
      "https://wildcaninestudios.com/policies/privacy",
      "https://wildcaninestudios.com/es/policies/privacy",
    ],
  ])(
    "F-05 AC-021 names both language versions of %s, English as x-default",
    async (id, english, spanish) => {
      for (const locale of ["en", "es"]) {
        const metadata = await pageMetadata(pageById(id), locale);
        expect(metadata.alternates?.languages).toEqual({
          en: english,
          es: spanish,
          "x-default": english,
        });
      }
    },
  );

  it("F-05 AC-021 gives every page of the D1 list its /es address as the Spanish version", () => {
    for (const page of sitePages) {
      const spanishPath = page === homePage ? "/es" : `/es${page.path}`;
      expect(pageAlternates(page)).toEqual({
        en: `${siteUrl}${page.path}`,
        es: `${siteUrl}${spanishPath}`,
        "x-default": `${siteUrl}${page.path}`,
      });
    }
  });
});
