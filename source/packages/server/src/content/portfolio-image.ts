import type { Repositories } from "../repositories/types.js";
import {
  IMAGE_KINDS,
  type ImageKind,
  type PortfolioImageStore,
} from "../portfolio/image-store.js";

// The public image read (F-10 AC-008): the bytes of a published photo's web
// size or thumbnail, for the photo's current image version only. Nothing else
// is served: any other size, an unknown or unpublished photo and an old
// version are all `not_found`, so the original can never be asked for.

export type PortfolioImageResult =
  | { readonly ok: true; readonly value: Uint8Array }
  | {
      readonly ok: false;
      readonly error: { readonly code: "not_found" | "unavailable" };
    };

const notFound = { ok: false, error: { code: "not_found" } } as const;
const unavailable = { ok: false, error: { code: "unavailable" } } as const;

const isImageKind = (size: string): size is ImageKind =>
  (IMAGE_KINDS as readonly string[]).includes(size);

export type PortfolioImageReader = (
  id: string,
  size: string,
  version: string,
) => Promise<PortfolioImageResult>;

function createReader(
  repositories: Repositories,
  store: PortfolioImageStore,
  publishedOnly: boolean,
): PortfolioImageReader {
  return async (id, size, version) => {
    if (!isImageKind(size)) return notFound;
    try {
      const found = await repositories.portfolioPhotos.get(id);
      if (!found.ok) return unavailable;
      const photo = found.value;
      if (
        photo === null ||
        (publishedOnly && !photo.published) ||
        photo.imageVersion !== version
      ) {
        return notFound;
      }
      const file = await store.read({ id, version }, size);
      return file.ok
        ? file
        : file.error.code === "not_found"
          ? notFound
          : unavailable;
    } catch {
      return unavailable;
    }
  };
}

export function createPortfolioImageReader(
  repositories: Repositories,
  store: PortfolioImageStore,
): PortfolioImageReader {
  return createReader(repositories, store, true);
}

/**
 * The admin form of the read (F-10 AC-018, AC-025): the same two sizes for the
 * photo's current version, published or not, so the admin can see a photo
 * before the site shows it. The original is still never served.
 */
export function createAdminPortfolioImageReader(
  repositories: Repositories,
  store: PortfolioImageStore,
): PortfolioImageReader {
  return createReader(repositories, store, false);
}
