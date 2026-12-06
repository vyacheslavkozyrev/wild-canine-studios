import { PAGE_TEXT_IDS, type PageTextId } from "@wcs/core";
import { pageText } from "../../../../site/content";
import {
  contentJson,
  methodNotAllowed,
  notFoundJson,
} from "../../public-endpoint";

function isPageTextId(value: string): value is PageTextId {
  return (PAGE_TEXT_IDS as readonly string[]).includes(value);
}

/**
 * A page text in both languages (F-07 AC-021); an unknown id is a 404 without
 * a read. Each field is picked by name (AC-022).
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  if (!isPageTextId(id)) return notFoundJson();
  return contentJson(async () => {
    const page = await pageText(id);
    return { id: page.id, body: { en: page.body.en, es: page.body.es } };
  });
}

export const POST = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;
export const OPTIONS = methodNotAllowed;
