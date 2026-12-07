import { withAdminRoute } from "../../../../../auth/guard";
import {
  adminContent,
  adminJson,
  adminMethodNotAllowed,
  adminResult,
  currentTime,
  photoFields,
  portfolioChanges,
  portfolioUnavailable,
  readJsonBody,
} from "../../admin-endpoint";

interface PhotoContext {
  readonly params: Promise<{ id: string }>;
}

/**
 * Saves a stored photo's texts, filters and flags through
 * `savePortfolioPhoto` (F-10 AC-032): an id not stored is a 404 and writes
 * nothing; the image, size, source and order stay as stored.
 */
export const PUT = withAdminRoute<PhotoContext>(async (request, context) => {
  const { id } = await context.params;
  const content = adminContent();
  const stored = await content.adminReader.portfolioPhotos();
  if (!stored.ok) return adminResult(stored);
  const found = stored.value.find((entry) => entry.photo.id === id);
  if (found === undefined) return adminJson({ error: "not_found" }, 404);
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  return adminResult(
    await content.changes.savePortfolioPhoto(
      { ...found.photo, ...photoFields(body.value) },
      currentTime(),
    ),
  );
});

/** Deletes a photo and its two files through `deletePortfolioPhoto`. */
export const DELETE = withAdminRoute<PhotoContext>(
  async (_request, context) => {
    const { id } = await context.params;
    const changes = await portfolioChanges();
    if (changes === null) return portfolioUnavailable();
    const result = await changes.deletePortfolioPhoto(id);
    return adminResult(result);
  },
);

const notAllowed = adminMethodNotAllowed("PUT, DELETE");
export {
  notAllowed as GET,
  notAllowed as POST,
  notAllowed as PATCH,
  notAllowed as OPTIONS,
};
