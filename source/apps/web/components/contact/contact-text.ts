import type { Locale } from "../../i18n/routing";
import { catalogValues } from "../../site/catalog-values";
import { loadTextPage, type TextSection } from "../text-page/text-page-text";

// The written text of the contact page (F-06 AC-020): the `contact` page text
// (F-07), a level-one heading with its intro, then one level-two section, the
// prints card. The studio's email, phone and Instagram are not in the text:
// they come from the studio settings (D8). Server code only: it reads the
// database.

export interface ContactText {
  readonly title: string;
  /** The intro under the heading, in Markdown. */
  readonly intro: string;
  /** The prints card: its heading and its text. */
  readonly prints: TextSection;
}

/** Reads the contact text of a language, with any value fields filled from
 * the catalog and the studio settings; fails naming the file unless it has
 * exactly one section, the prints card. */
export async function loadContactText(locale: Locale): Promise<ContactText> {
  const file = `${locale}/contact.md`;
  const text = await loadTextPage(
    locale,
    "contact",
    await catalogValues(locale),
  );
  const [prints, ...rest] = text.sections;
  if (prints === undefined || rest.length > 0) {
    throw new Error(
      `${file}: the file needs exactly one "## " section, the prints card`,
    );
  }
  return { title: text.title, intro: text.intro, prints };
}
