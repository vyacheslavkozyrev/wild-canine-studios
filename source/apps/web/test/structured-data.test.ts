import { cleanup } from "@testing-library/react";
import {
  LAUNCH_SERVICES,
  SERVICE_AREA,
  STUDIO,
  type StudioSettingsDocument,
} from "@wcs/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import HomePage from "../app/[locale]/page";
import { jsonLdText, localBusiness, offerPrice } from "../site/structured-data";
import { launchStudio } from "./content-helpers";
import { messageAt, renderInLocale } from "./intl-helpers";

vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

afterEach(cleanup);

const locales = ["en", "es"] as const;

const activeServices = LAUNCH_SERVICES.filter((service) => service.active).sort(
  (a, b) => a.sortOrder - b.sortOrder,
);

/** The JSON-LD blocks the home page renders, parsed. */
async function homeJsonLd(locale: string): Promise<Record<string, unknown>[]> {
  const page = await HomePage({ params: Promise.resolve({ locale }) });
  const { container } = renderInLocale(locale, page);
  return [
    ...container.querySelectorAll('script[type="application/ld+json"]'),
  ].map(
    (script) => JSON.parse(script.textContent ?? "") as Record<string, unknown>,
  );
}

describe("offerPrice", () => {
  it.each([
    [0, "0.00"],
    [5, "0.05"],
    [2000, "20.00"],
    [17599, "175.99"],
    [123456789, "1234567.89"],
  ])("F-06 AC-037 gives %i cents as the offer price %s", (cents, price) => {
    expect(offerPrice(cents)).toBe(price);
  });

  it.each([-1, 12.5, Number.NaN])(
    "F-06 AC-037 refuses %s, which is not a whole number of cents",
    (cents) => {
      expect(() => offerPrice(cents)).toThrow(/not a whole number of cents/);
    },
  );
});

describe("F-06 home page structured data (AC-037)", () => {
  it.each(locales)(
    "F-06 AC-037 the %s home page has one LocalBusiness block with the studio details",
    async (locale) => {
      const blocks = await homeJsonLd(locale);
      expect(blocks).toHaveLength(1);
      const business = blocks[0];
      expect(business).toMatchObject({
        "@context": "https://schema.org",
        "@type": "LocalBusiness",
        name: STUDIO.name,
        url: STUDIO.siteUrl,
        email: STUDIO.email,
        logo: `${STUDIO.siteUrl}/brand/logo.svg`,
        description: messageAt(locale, "Metadata.descriptions.home"),
      });
    },
  );

  it.each(locales)(
    "F-06 AC-037 the %s address has only the town, state and country",
    async (locale) => {
      const [business] = await homeJsonLd(locale);
      expect(business?.address).toEqual({
        "@type": "PostalAddress",
        addressLocality: "Buffalo Grove",
        addressRegion: "IL",
        addressCountry: "US",
      });
      const text = JSON.stringify(business);
      expect(text).not.toMatch(/streetAddress|postalCode/);
    },
  );

  it.each(locales)(
    "F-06 AC-037 the %s area served is Buffalo Grove and the service radius",
    async (locale) => {
      const [business] = await homeJsonLd(locale);
      expect(business?.areaServed).toEqual([
        { "@type": "City", name: "Buffalo Grove, IL" },
        {
          "@type": "GeoCircle",
          geoMidpoint: {
            "@type": "GeoCoordinates",
            address: business?.address,
          },
          geoRadius: `${String(SERVICE_AREA.radiusMiles)} mi`,
        },
      ]);
    },
  );

  it.each(locales)(
    "F-06 AC-037 the %s offers are the active services with their USD prices",
    async (locale) => {
      const [business] = await homeJsonLd(locale);
      expect(business?.makesOffer).toEqual(
        activeServices.map((service) => ({
          "@type": "Offer",
          price: offerPrice(service.priceCents),
          priceCurrency: "USD",
          itemOffered: {
            "@type": "Service",
            name: service.name[locale],
            description: service.description[locale],
          },
        })),
      );
    },
  );

  it.each(locales)(
    "F-06 AC-037 the %s block has no telephone and no Instagram while none is set",
    async (locale) => {
      const [business] = await homeJsonLd(locale);
      expect(business).not.toHaveProperty("telephone");
      expect(business).not.toHaveProperty("sameAs");
    },
  );

  it("F-06 AC-037 includes the telephone and the Instagram link once they are set", () => {
    const studio: StudioSettingsDocument = {
      ...launchStudio,
      phone: "(847) 555-0100",
      instagramHandle: "wildcaninestudios",
    };
    const business = localBusiness({
      locale: "en",
      description: "A studio",
      services: activeServices,
      studio,
    });
    expect(business.telephone).toBe("(847) 555-0100");
    expect(business.sameAs).toEqual([
      "https://www.instagram.com/wildcaninestudios/",
    ]);
  });

  it("F-06 AC-037 lists no offers when no service is active", () => {
    const business = localBusiness({
      locale: "es",
      description: "Un estudio",
      services: [],
      studio: launchStudio,
    });
    expect(business.makesOffer).toEqual([]);
  });
});

describe("jsonLdText", () => {
  it("F-06 AC-037 escapes < so a value cannot close the script element", () => {
    const text = jsonLdText({ description: "</script><script>alert(1)" });
    expect(text).not.toContain("<");
    expect(JSON.parse(text)).toEqual({
      description: "</script><script>alert(1)",
    });
  });
});
