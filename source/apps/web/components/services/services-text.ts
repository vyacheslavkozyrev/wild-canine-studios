import { fillValueFields } from "../../site/value-fields";
import type { Locale } from "../../i18n/routing";
import { catalogValues } from "../../site/catalog-values";
import { pageText } from "../../site/content";

// The written text of the services page (F-06 AC-013): the `services` page
// text (F-07) holds the level-one heading, the intro and the five
// explanation boxes, each a level-two heading and its text, in the order of
// `SERVICE_NOTES`. The amounts and periods in it are value fields, filled from
// the catalog when the page is read (D5, AC-014). Server code only: it reads
// the database.

/** The explanation boxes of screens 04 and 05, in the order of the file. */
export const SERVICE_NOTES = [
  "extras",
  "deposit",
  "referral",
  "prints",
  "delivery",
] as const;

export type ServiceNoteId = (typeof SERVICE_NOTES)[number];

export interface ServiceNote {
  readonly id: ServiceNoteId;
  readonly title: string;
  /** The box's text, in Markdown. */
  readonly text: string;
}

export interface ServicesText {
  readonly title: string;
  /** The intro under the heading, in Markdown. */
  readonly intro: string;
  readonly notes: readonly ServiceNote[];
}

const TITLE = /^#[ \t]+(.+?)[ \t]*$/;
const NOTE = /^##[ \t]+(.+?)[ \t]*$/;
/** Any other heading: the boxes are the page's sections, so the file may
 * hold no other. */
const HEADING = /^#{1,6}[ \t]/;

/** Splits the body of a services file into its parts; fails naming the file
 * and the part that is missing, so a broken file stops the build. */
export function parseServicesText(
  body: string,
  file = "services.md",
): ServicesText {
  const lines = body.split(/\r?\n/);
  const first = lines.findIndex((line) => line.trim() !== "");
  const title = TITLE.exec(lines[first] ?? "")?.[1];
  if (title === undefined) {
    throw new Error(`${file}: the file must start with a "# " heading`);
  }
  const intro: string[] = [];
  const notes: { title: string; text: string[] }[] = [];
  for (const line of lines.slice(first + 1)) {
    const noteTitle = NOTE.exec(line)?.[1];
    if (noteTitle !== undefined) {
      notes.push({ title: noteTitle, text: [] });
    } else if (HEADING.test(line)) {
      throw new Error(
        `${file}: only the first line may be a "# " heading, and the boxes are "## " headings`,
      );
    } else {
      (notes.at(-1)?.text ?? intro).push(line);
    }
  }
  const introText = intro.join("\n").trim();
  if (introText === "") {
    throw new Error(`${file}: the intro under the "# " heading is empty`);
  }
  if (notes.length !== SERVICE_NOTES.length) {
    throw new Error(
      `${file}: the page needs ${String(SERVICE_NOTES.length)} "## " boxes (${SERVICE_NOTES.join(", ")}), found ${String(notes.length)}`,
    );
  }
  return {
    title,
    intro: introText,
    notes: SERVICE_NOTES.map((id, index) => {
      const note = notes[index];
      const text = note?.text.join("\n").trim() ?? "";
      if (note === undefined || text === "") {
        throw new Error(`${file}: the "${id}" box has no text`);
      }
      return { id, title: note.title, text };
    }),
  };
}

/** Reads the services text of a language with its value fields filled from
 * the catalog and the studio settings. */
export async function loadServicesText(locale: Locale): Promise<ServicesText> {
  const [values, text] = await Promise.all([
    catalogValues(locale),
    pageText("services"),
  ]);
  // Errors name the seed file the text came from
  // (`content/<locale>/services.md`).
  const file = `${locale}/services.md`;
  return parseServicesText(
    fillValueFields(text.body[locale], values, file),
    file,
  );
}
