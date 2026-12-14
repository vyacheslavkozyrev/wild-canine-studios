import type { Locale } from "../../i18n/routing";
import { ContentReadError } from "../../site/content";
import { loadTextPage } from "../text-page/text-page-text";

/** The back-up advice of the client's gallery, in Markdown: the text of the `gallery` page
 * text in the database (F-18 AC-027, decision 30), in the language of the page. Server
 * code only. A database seeded before F-18 has no such document: the advice is then empty
 * and the page shows no advice, instead of failing. */
export async function loadGalleryAdvice(locale: Locale): Promise<string> {
  const file = `${locale}/gallery.md`;
  let page;
  try {
    page = await loadTextPage(locale, "gallery", {});
  } catch (error) {
    if (error instanceof ContentReadError && error.error.code === "not_found") {
      return "";
    }
    throw error;
  }
  if (page.sections.length > 0) {
    throw new Error(`${file}: the file may have no "## " sections`);
  }
  return page.intro;
}
