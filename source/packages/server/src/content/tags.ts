import type { PageTextId, PolicyId } from "@wcs/core";

// The cache tags of the public content (F-07 AC-013, AC-019): `web` tags each
// cached read with them, and the change functions revalidate the tags of the
// content they changed. Defined once here, so the two cannot drift apart.

/** The studio settings, shown on every public page. */
export const STUDIO_TAG = "studio";

/** The services and the pricing settings. */
export const CATALOG_TAG = "catalog";

/** The portfolio photos. */
export const PORTFOLIO_TAG = "portfolio";

/** A page text, such as `page:faq`. */
export const pageTag = (id: PageTextId) => `page:${id}`;

/** A policy's versions, such as `policy:release`. */
export const policyTag = (id: PolicyId) => `policy:${id}`;

/** The holiday dates and their slots, shown in the offer band (F-12). */
export const HOLIDAY_TAG = "holidays";

/** The published reviews, shown on the reviews page (F-22). */
export const REVIEWS_TAG = "reviews";
