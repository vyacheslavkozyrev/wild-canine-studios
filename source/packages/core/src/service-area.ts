import type { LocalizedText } from "./entities.js";

export interface ServiceArea {
  /** Town and state of the base; never a street address. */
  readonly baseCity: string;
  readonly baseState: string;
  readonly radiusMiles: number;
  /** Travel fee inside the area, in cents. */
  readonly travelFeeCents: number;
  readonly statement: LocalizedText;
}

/**
 * The studio's service area (idea decision 20), stated the same way
 * everywhere; the statement follows the booking policies
 * (`content/en/policies/booking.md` of the web app), "Requesting a session".
 */
export const SERVICE_AREA: ServiceArea = {
  baseCity: "Buffalo Grove",
  baseState: "IL",
  radiusMiles: 30,
  travelFeeCents: 0,
  statement: {
    en: "Sessions take place on location in Buffalo Grove, Illinois and nearby suburbs (up to 30 miles), at no travel fee.",
    es: "Las sesiones se realizan en el lugar que usted elija, en Buffalo Grove, Illinois, y los suburbios cercanos (hasta 30 millas), sin costo de traslado.",
  },
};
