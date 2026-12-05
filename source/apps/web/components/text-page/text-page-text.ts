import { readers, type CatalogReader } from "@wcs/server";
import { loadContent, type ValueFields } from "../../content/load";
import { catalogValues } from "../../site/catalog-values";

// The written text of the About and FAQ pages (F-06 AC-015 to AC-018):
// `content/<locale>/about.md`, `faq.md` and `prepare.md`. Each file starts
// with a level-one heading and its text; the FAQ adds one level-two heading
// per question, followed by its answer. The amounts and periods in them are
// value fields, filled from the catalog when the page is built (D5, AC-018).
// Server code only: it reads the content files.

export interface TextSection {
  readonly title: string;
  /** The section's text, in Markdown. */
  readonly text: string;
}

export interface TextPageText {
  readonly title: string;
  /** The text under the level-one heading, in Markdown. */
  readonly intro: string;
  /** The level-two sections, in the file's order. */
  readonly sections: readonly TextSection[];
}

export interface AboutText {
  readonly title: string;
  /** The page's text, in Markdown. */
  readonly text: string;
}

export interface FaqText {
  readonly title: string;
  /** The intro under the heading, in Markdown. */
  readonly intro: string;
  readonly questions: readonly TextSection[];
  /** "What to prepare for the session", the last section of the page. */
  readonly prepare: TextSection;
}

const TITLE = /^#[ \t]+(.+?)[ \t]*$/;
const SECTION = /^##[ \t]+(.+?)[ \t]*$/;
/** Any other heading: the sections are the page's own, so the file may hold
 * no other. */
const HEADING = /^#{1,6}[ \t]/;

/** Splits the body of a text page's file into its heading, its intro and its
 * sections; fails naming the file and the part that is missing, so a broken
 * file stops the build. */
export function parseTextPage(body: string, file = "content"): TextPageText {
  const lines = body.split(/\r?\n/);
  const first = lines.findIndex((line) => line.trim() !== "");
  const title = TITLE.exec(lines[first] ?? "")?.[1];
  if (title === undefined) {
    throw new Error(`${file}: the file must start with a "# " heading`);
  }
  const intro: string[] = [];
  const sections: { title: string; text: string[] }[] = [];
  for (const line of lines.slice(first + 1)) {
    const sectionTitle = SECTION.exec(line)?.[1];
    if (sectionTitle !== undefined) {
      sections.push({ title: sectionTitle, text: [] });
    } else if (HEADING.test(line)) {
      throw new Error(
        `${file}: only the first line may be a "# " heading, and the sections are "## " headings`,
      );
    } else {
      (sections.at(-1)?.text ?? intro).push(line);
    }
  }
  const introText = intro.join("\n").trim();
  if (introText === "") {
    throw new Error(`${file}: the text under the "# " heading is empty`);
  }
  return {
    title,
    intro: introText,
    sections: sections.map((section) => {
      const text = section.text.join("\n").trim();
      if (text === "") {
        throw new Error(`${file}: the section "${section.title}" has no text`);
      }
      return { title: section.title, text };
    }),
  };
}

function loadTextPage(
  locale: string,
  name: string,
  values: ValueFields,
  root: string | undefined,
): TextPageText {
  const { body } = loadContent(locale, name, values, root);
  return parseTextPage(body, `${locale}/${name}.md`);
}

function withoutSections(text: TextPageText, file: string): TextPageText {
  if (text.sections.length > 0) {
    throw new Error(`${file}: the file may have no "## " sections`);
  }
  return text;
}

/** Reads the About text of a language with its value fields filled from the
 * catalog reader (AC-015). */
export async function loadAboutText(
  locale: string,
  catalog: CatalogReader = readers().catalog,
  root?: string,
): Promise<AboutText> {
  const values = await catalogValues(locale, catalog);
  const about = withoutSections(
    loadTextPage(locale, "about", values, root),
    `${locale}/about.md`,
  );
  return { title: about.title, text: about.intro };
}

/** Reads the FAQ of a language and its "What to prepare" section, with their
 * value fields filled from the catalog reader (AC-016 to AC-018). */
export async function loadFaqText(
  locale: string,
  catalog: CatalogReader = readers().catalog,
  root?: string,
): Promise<FaqText> {
  const values = await catalogValues(locale, catalog);
  const faq = loadTextPage(locale, "faq", values, root);
  if (faq.sections.length === 0) {
    throw new Error(`${locale}/faq.md: the FAQ needs "## " questions`);
  }
  const prepare = withoutSections(
    loadTextPage(locale, "prepare", values, root),
    `${locale}/prepare.md`,
  );
  return {
    title: faq.title,
    intro: faq.intro,
    questions: faq.sections,
    prepare: { title: prepare.title, text: prepare.intro },
  };
}
