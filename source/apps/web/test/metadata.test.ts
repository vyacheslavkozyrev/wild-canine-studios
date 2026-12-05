import { describe, expect, it, vi } from "vitest";
import {
  descriptionKey,
  pageAddress,
  pageAlternates,
  pageMetadata,
} from "../site/metadata";
import {
  homePage,
  navigationPages,
  pageById,
  sitePages,
  type PageId,
} from "../site/pages";
import { launchStudio } from "./content-helpers";
import { messageAt } from "./intl-helpers";

const { siteUrl } = launchStudio;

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
      expect(pageAlternates(siteUrl, page)).toEqual({
        en: `${siteUrl}${page.path}`,
        es: `${siteUrl}${spanishPath}`,
        "x-default": `${siteUrl}${page.path}`,
      });
    }
  });
});

describe("F-06 titles, descriptions and canonical links", () => {
  const locales = ["en", "es"] as const;

  it.each<[string, string]>([
    ["en", "Wild Canine Studios — Pet photography in Buffalo Grove, IL"],
    ["es", "Wild Canine Studios — Fotografía de mascotas en Buffalo Grove, IL"],
  ])(
    "F-06 AC-035 titles the home page in %s with the studio, pet photography and Buffalo Grove",
    async (locale, title) => {
      const metadata = await pageMetadata(pageById("home"), locale);
      expect(metadata.title).toBe(title);
      expect(String(metadata.title)).toMatch(/Wild Canine Studios/);
      expect(String(metadata.title)).toMatch(/Buffalo Grove/);
    },
  );

  it.each(locales)(
    "F-06 AC-035 gives every page in %s a description of 50 to 160 characters from its message file",
    async (locale) => {
      for (const page of sitePages) {
        const metadata = await pageMetadata(page, locale);
        const description = metadata.description;
        expect(description, page.id).toBe(
          messageAt(locale, descriptionKey(page)),
        );
        expect(typeof description, page.id).toBe("string");
        expect(String(description).length, page.id).toBeGreaterThanOrEqual(50);
        expect(String(description).length, page.id).toBeLessThanOrEqual(160);
      }
    },
  );

  it.each(locales)(
    "F-06 AC-035 keeps the descriptions in %s unique across the pages",
    async (locale) => {
      const descriptions = await Promise.all(
        sitePages.map(
          async (page) => (await pageMetadata(page, locale)).description,
        ),
      );
      expect(new Set(descriptions).size).toBe(sitePages.length);
    },
  );

  it("F-06 AC-035 writes the Spanish descriptions in Spanish, not as copies of the English ones", async () => {
    for (const page of sitePages) {
      const english = (await pageMetadata(page, "en")).description;
      const spanish = (await pageMetadata(page, "es")).description;
      expect(spanish, page.id).not.toBe(english);
    }
  });

  it.each<[PageId, RegExp]>([
    ["home", /pet photography/i],
    ["services", /prices/i],
    ["about", /About Wild Canine Studios/],
    ["faq", /questions/i],
    ["contact", /Contact/],
    ["policies/booking", /deposit/i],
    ["policies/rules", /leashes/i],
    ["policies/liability", /Liability/],
    ["policies/release", /photo release/i],
    ["policies/gallery", /gallery/i],
    ["policies/reviews", /Review policy/],
    ["policies/terms", /Site terms/],
    ["policies/privacy", /Privacy policy/],
  ])("F-06 AC-035 describes the content of %s", async (id, content) => {
    const metadata = await pageMetadata(pageById(id), "en");
    expect(String(metadata.description)).toMatch(content);
  });

  it.each<[PageId, string, string]>([
    ["home", "en", "https://wildcaninestudios.com/"],
    ["home", "es", "https://wildcaninestudios.com/es"],
    ["services", "en", "https://wildcaninestudios.com/services"],
    ["services", "es", "https://wildcaninestudios.com/es/services"],
    [
      "policies/privacy",
      "es",
      "https://wildcaninestudios.com/es/policies/privacy",
    ],
  ])(
    "F-06 AC-036 links %s in %s to its own absolute address %s",
    async (id, locale, canonical) => {
      const metadata = await pageMetadata(pageById(id), locale);
      expect(metadata.alternates?.canonical).toBe(canonical);
    },
  );

  it.each(locales)(
    "F-06 AC-036 gives every page in %s a canonical link and absolute hreflang addresses on the site",
    async (locale) => {
      for (const page of sitePages) {
        const metadata = await pageMetadata(page, locale);
        expect(metadata.alternates?.canonical, page.id).toBe(
          pageAddress(siteUrl, page, locale),
        );
        expect(metadata.alternates?.canonical, page.id).toBe(
          metadata.alternates?.languages?.[locale],
        );
        const addresses = [
          String(metadata.alternates?.canonical),
          ...Object.values(metadata.alternates?.languages ?? {}).map(String),
        ];
        for (const address of addresses) {
          expect(address, page.id).toMatch(
            /^https:\/\/wildcaninestudios\.com\//,
          );
        }
      }
    },
  );

  it("answers not found for a locale the site does not have", async () => {
    await expect(pageMetadata(pageById("home"), "fr")).rejects.toMatchObject({
      digest: "NEXT_HTTP_ERROR_FALLBACK;404",
    });
  });
});
