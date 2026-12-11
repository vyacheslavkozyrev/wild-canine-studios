import { z } from "zod";
import type { Id } from "../entities.js";
import type { Result } from "../result.js";
import { parseWith } from "../validate.js";

/**
 * The client's photo selection: unique ids of photos in the gallery, at least
 * the service's photo count, or every photo when the gallery has fewer.
 */
export function selectionSchema(
  galleryPhotoIds: readonly Id[],
  photoCount: number,
) {
  const inGallery = new Set(galleryPhotoIds);
  const minimum = Math.min(photoCount, inGallery.size);
  return z.object({
    photoIds: z
      .array(z.string("invalid_input"), "invalid_input")
      .superRefine((ids, ctx) => {
        const seen = new Set<Id>();
        for (const [index, id] of ids.entries()) {
          const message = !inGallery.has(id)
            ? "photo_not_in_gallery"
            : seen.has(id)
              ? "photo_id_duplicate"
              : undefined;
          if (message) {
            ctx.addIssue({ code: "custom", message, path: [index] });
            return;
          }
          seen.add(id);
        }
      })
      .refine((ids) => ids.length >= minimum, "invalid_count"),
  });
}

export type Selection = z.output<ReturnType<typeof selectionSchema>>;

export function validateSelection(
  input: unknown,
  galleryPhotoIds: readonly Id[],
  photoCount: number,
): Result<Selection> {
  return parseWith(selectionSchema(galleryPhotoIds, photoCount), input);
}
