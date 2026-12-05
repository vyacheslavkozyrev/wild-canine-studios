import {
  isWholeCents,
  type Service,
  type StudioSettingsDocument,
} from "@wcs/core";
import type { Locale } from "../i18n/routing";
import { instagramHref } from "./studio-links";

/**
 * An amount of cents as the decimal price of a schema.org offer (`"100.00"`).
 * It only places the decimal point in the digits; it never computes a price.
 */
export function offerPrice(cents: number): string {
  if (!isWholeCents(cents)) {
    throw new Error(
      `offerPrice: ${String(cents)} is not a whole number of cents`,
    );
  }
  const digits = String(cents).padStart(3, "0");
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

export interface LocalBusinessInput {
  readonly locale: Locale;
  /** The studio's description in the page's language. */
  readonly description: string;
  readonly services: readonly Service[];
  /** The studio settings of the database (F-07 AC-015). */
  readonly studio: StudioSettingsDocument;
}

/**
 * The studio as schema.org `LocalBusiness` for the home page (F-06 AC-037):
 * the address holds only the town, state and country (idea decision 29), the
 * area served is the base town and the service radius, and the services are
 * offers in USD. Telephone and Instagram appear only once they are set (D8).
 */
export function localBusiness({
  locale,
  description,
  services,
  studio,
}: LocalBusinessInput): Record<string, unknown> {
  const area = studio.serviceArea;
  const address = {
    "@type": "PostalAddress",
    addressLocality: area.baseCity,
    addressRegion: area.baseState,
    addressCountry: "US",
  };
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: studio.name,
    url: studio.siteUrl,
    email: studio.email,
    logo: `${studio.siteUrl}/brand/logo.svg`,
    image: `${studio.siteUrl}/brand/logo.svg`,
    description,
    address,
    areaServed: [
      {
        "@type": "City",
        name: `${area.baseCity}, ${area.baseState}`,
      },
      {
        "@type": "GeoCircle",
        geoMidpoint: { "@type": "GeoCoordinates", address },
        geoRadius: `${String(area.radiusMiles)} mi`,
      },
    ],
    makesOffer: services.map((service) => ({
      "@type": "Offer",
      price: offerPrice(service.priceCents),
      priceCurrency: "USD",
      itemOffered: {
        "@type": "Service",
        name: service.name[locale],
        description: service.description[locale],
      },
    })),
    ...(studio.phone === "" ? {} : { telephone: studio.phone }),
    ...(studio.instagramHandle === ""
      ? {}
      : { sameAs: [instagramHref(studio.instagramHandle)] }),
  };
}

/**
 * The JSON-LD text of a `<script type="application/ld+json">`, with `<`
 * escaped so no value can close the script element.
 */
export function jsonLdText(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
