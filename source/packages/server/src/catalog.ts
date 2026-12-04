import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  type PricingSettings,
  type Service,
} from "@wcs/core";

/** Reads the services and the pricing settings the public pages show (F-06 D1). */
export interface CatalogReader {
  /** The active services, in their sort order. */
  activeServices(): Promise<readonly Service[]>;
  pricingSettings(): Promise<PricingSettings>;
}

/**
 * The in-memory catalog until F-10 stores it in the database; by default the
 * launch services and settings of `core` (F-06 D3).
 */
export function createCatalogMock(
  services: readonly Service[] = LAUNCH_SERVICES,
  settings: PricingSettings = DEFAULT_PRICING_SETTINGS,
): CatalogReader {
  return {
    activeServices: () =>
      Promise.resolve(
        services
          .filter((service) => service.active)
          .sort((a, b) => a.sortOrder - b.sortOrder),
      ),
    pricingSettings: () => Promise.resolve(settings),
  };
}
