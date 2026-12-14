import {
  createGalleryAttemptGuard,
  type GalleryAttemptGuard,
} from "@wcs/server";

// The one wrong-password guard of the gallery (F-18 AC-024, AC-040): its counts live in the
// memory of the single replica (decision 13), so the password change and the client's
// unlock must reach the same one. Like the booking guard it is kept on `globalThis`, so
// every bundle of a route shares it. Nothing here logs.

const GUARD_KEY = Symbol.for("wcs.gallery.attemptGuard");

type GuardHolder = { [GUARD_KEY]?: GalleryAttemptGuard };

/** The single guard of the process. */
export function galleryGuard(): GalleryAttemptGuard {
  const holder = globalThis as GuardHolder;
  holder[GUARD_KEY] ??= createGalleryAttemptGuard(() => new Date());
  return holder[GUARD_KEY];
}
