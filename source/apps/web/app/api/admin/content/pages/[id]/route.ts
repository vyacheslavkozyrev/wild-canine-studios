import { PAGE_TEXT_IDS, type LocalizedText, type PageTextId } from "@wcs/core";
import { withAdminRoute } from "../../../../../../auth/guard";
import {
  adminContent,
  adminJson,
  adminMethodNotAllowed,
  adminResult,
  currentTime,
  readJsonBody,
} from "../../../admin-endpoint";

interface PageTextContext {
  readonly params: Promise<{ id: string }>;
}

function isPageTextId(value: string): value is PageTextId {
  return (PAGE_TEXT_IDS as readonly string[]).includes(value);
}

const notFound = () => adminJson({ error: "not_found" }, 404);

/** A page text in both languages, read fresh; an unknown id is a 404 without
 * a read (F-08 AC-031, AC-042). */
export const GET = withAdminRoute<PageTextContext>(
  async (_request, context) => {
    const { id } = await context.params;
    if (!isPageTextId(id)) return notFound();
    return adminResult(await adminContent().reader.pageText(id));
  },
);

/** Saves a page text through `savePageText` (AC-032, AC-042). */
export const PUT = withAdminRoute<PageTextContext>(async (request, context) => {
  const { id } = await context.params;
  if (!isPageTextId(id)) return notFound();
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  // Only the shape is known here: `core` checks both texts before the write.
  const texts = body.value.body as LocalizedText;
  return adminResult(
    await adminContent().changes.savePageText(
      { id, body: texts },
      currentTime(),
    ),
  );
});

const notAllowed = adminMethodNotAllowed("GET, PUT");
export {
  notAllowed as POST,
  notAllowed as PATCH,
  notAllowed as DELETE,
  notAllowed as OPTIONS,
};
