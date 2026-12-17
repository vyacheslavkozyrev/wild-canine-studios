import type { Locale } from "../../i18n/routing";
import { ContentReadError } from "../../site/content";
import { loadTextPage, type TextPageText } from "../text-page/text-page-text";

async function readGalleryText(
  locale: Locale,
): Promise<TextPageText | undefined> {
  try {
    return await loadTextPage(locale, "gallery", {});
  } catch (error) {
    if (error instanceof ContentReadError && error.error.code === "not_found") {
      return undefined;
    }
    throw error;
  }
}

/** The back-up advice of the client's gallery, in Markdown: the text of the `gallery` page
 * text in the database (F-18 AC-027, decision 30), in the language of the page. Server
 * code only. A database seeded before F-18 has no such document: the advice is then empty
 * and the page shows no advice, instead of failing. */
export async function loadGalleryAdvice(locale: Locale): Promise<string> {
  return (await readGalleryText(locale))?.intro ?? "";
}

/** The values the closed gallery's text names as `{fee}`, `{days}` and `{date}`. */
export interface ClosedTextValues {
  readonly feeCents: number;
  readonly days: number;
  /** The end of the storage period, already written in the page's language. */
  readonly storedUntilOn: string;
}

/** The closed gallery's text (F-21 AC-009, AC-011): the section of the `gallery` page text
 * with the fee, days and storage end filled, and the back-up advice. `undefined` when the
 * database holds no such section (a database seeded before F-21): the page then says that
 * restoring is not available. */
export async function loadClosedText(
  locale: Locale,
  values: ClosedTextValues,
): Promise<{ offer: string; advice: string } | undefined> {
  const page = await readGalleryText(locale);
  const section = page?.sections[0];
  if (page === undefined || section === undefined) return undefined;
  const fields: Record<string, string> = {
    fee: feeText(values.feeCents),
    days: String(values.days),
    date: values.storedUntilOn,
  };
  return {
    offer: section.text.replace(
      /\{(fee|days|date)\}/g,
      (_, name: string) => fields[name] ?? "",
    ),
    advice: page.intro,
  };
}

/** The fee as the closed page's button writes it ($20). */
export function feeText(feeCents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    ...(feeCents % 100 === 0 ? { minimumFractionDigits: 0 } : {}),
  }).format(feeCents / 100);
}
