import { createCatalogMock, type CatalogReader } from "./catalog";
import { createPortfolioMock, type PortfolioReader } from "./portfolio";

/** The data the public pages and endpoints read (F-06 D1). */
export interface Readers {
  readonly catalog: CatalogReader;
  readonly portfolio: PortfolioReader;
}

const current: Readers = {
  catalog: createCatalogMock(),
  portfolio: createPortfolioMock(),
};

/**
 * The one place the pages and the endpoints get their readers from, so
 * swapping an implementation (F-10, F-11) changes both.
 */
export function readers(): Readers {
  return current;
}
