import type { GalleryPageView } from "@wcs/server";

// PLACEHOLDER of F-18 T016: the unlocked gallery (screens 13 to 15) is built by T017, which
// replaces this component. It renders no text and no photo.
export function GalleryView({ view }: { view: GalleryPageView }) {
  return <section data-gallery-placeholder data-total={view.total} />;
}
