import { readers, type CatalogReader } from "@wcs/server";
import { loadContent } from "../../content/load";
import { catalogValues } from "../../site/catalog-values";

// The written text of the home page (F-06 AC-006, AC-010): `content/<locale>/
// home.md` holds the level-one heading, the intro and the four steps of "How
// it works", each step a level-three heading and its text. The amounts and
// periods in it are value fields, filled from the catalog when the page is
// built (D5). Server code only: it reads the content file.

export interface HomeStep {
  readonly title: string;
  /** The step's text, in Markdown. */
  readonly text: string;
}

export interface HomeText {
  readonly headline: string;
  /** The intro under the heading, in Markdown. */
  readonly intro: string;
  readonly steps: readonly HomeStep[];
}

/** The number of steps "How it works" shows (screens 01, 02). */
export const HOME_STEPS = 4;

const HEADLINE = /^#[ \t]+(.+?)[ \t]*$/;
const STEP = /^###[ \t]+(.+?)[ \t]*$/;
/** A level-one or level-two heading: the page has one `h1`, and its sections
 * are the components' own, so the file may hold no other. */
const PAGE_HEADING = /^#{1,2}[ \t]/;

/** Splits the body of a home file into its parts; fails naming the file and
 * the part that is missing, so a broken file stops the build. */
export function parseHomeText(body: string, file = "home.md"): HomeText {
  const lines = body.split(/\r?\n/);
  const first = lines.findIndex((line) => line.trim() !== "");
  const headline = HEADLINE.exec(lines[first] ?? "")?.[1];
  if (headline === undefined) {
    throw new Error(`${file}: the file must start with a "# " heading`);
  }
  const intro: string[] = [];
  const steps: { title: string; text: string[] }[] = [];
  for (const line of lines.slice(first + 1)) {
    if (PAGE_HEADING.test(line)) {
      throw new Error(
        `${file}: only the first line may be a "# " heading, and no "## " heading is allowed`,
      );
    }
    const title = STEP.exec(line)?.[1];
    if (title !== undefined) {
      steps.push({ title, text: [] });
    } else {
      const current = steps.at(-1);
      if (current === undefined) {
        intro.push(line);
      } else {
        current.text.push(line);
      }
    }
  }
  const introText = intro.join("\n").trim();
  if (introText === "") {
    throw new Error(`${file}: the intro under the "# " heading is empty`);
  }
  if (steps.length !== HOME_STEPS) {
    throw new Error(
      `${file}: "How it works" needs ${String(HOME_STEPS)} "### " steps, found ${String(steps.length)}`,
    );
  }
  return {
    headline,
    intro: introText,
    steps: steps.map((step, index) => {
      const text = step.text.join("\n").trim();
      if (text === "") {
        throw new Error(`${file}: step ${String(index + 1)} has no text`);
      }
      return { title: step.title, text };
    }),
  };
}

/** Reads the home text of a language with its value fields filled from the
 * catalog reader. */
export async function loadHomeText(
  locale: string,
  catalog: CatalogReader = readers().catalog,
  root?: string,
): Promise<HomeText> {
  const values = await catalogValues(locale, catalog);
  const { body } = loadContent(locale, "home", values, root);
  return parseHomeText(body, `${locale}/home.md`);
}
