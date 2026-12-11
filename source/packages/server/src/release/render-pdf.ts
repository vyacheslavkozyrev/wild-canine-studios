import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { PDFFont } from "pdf-lib";
import type { CopyLine, ReleaseCopyContent } from "@wcs/core";

// Draws the signed copy of a release (F-15 AC-025, AC-028) from the data of
// `releaseCopyContent`. It decides only the layout, never what is signed.
// Standard fonts: the Latin accents of Spanish are in their character set. A
// letter outside it is first drawn without its accent; one that has no Latin
// form (another script in a name) is drawn as "?" and the copy then ends with a
// note that the stored record holds the exact text.

const PAGE = { width: 612, height: 792 } as const;
const MARGIN = 54;
const TEXT_WIDTH = PAGE.width - 2 * MARGIN;
const BODY_SIZE = 10.5;
const BODY_LEADING = 14;
const TITLE_SIZE = 20;
const HEADING_SIZE = 13;

interface Fonts {
  readonly regular: PDFFont;
  readonly bold: PDFFont;
}

const LOSSY_NOTE = {
  en: "Note: some characters could not be drawn in this copy and appear as ?. The stored signed record holds the exact text.",
  es: "Nota: algunos caracteres no pudieron dibujarse en esta copia y aparecen como ?. El registro firmado almacenado contiene el texto exacto.",
} as const;

/** Set when a character had to be replaced by "?". */
interface Loss {
  lossy: boolean;
}

function printable(font: PDFFont, text: string, loss: Loss): string {
  const supported = new Set(font.getCharacterSet());
  let out = "";
  for (const ch of text.replace(/\t/g, "  ")) {
    if (supported.has(ch.codePointAt(0) ?? 0)) {
      out += ch;
      continue;
    }
    const base = ch.normalize("NFD").replace(/\p{M}/gu, "");
    if (
      base !== "" &&
      [...base].every((b) => supported.has(b.codePointAt(0) ?? 0))
    ) {
      out += base;
    } else {
      out += "?";
      loss.lossy = true;
    }
  }
  return out;
}

/** Splits `text` on line breaks, then wraps each line to `width`. */
function wrap(
  font: PDFFont,
  size: number,
  text: string,
  width: number,
  loss: Loss,
): string[] {
  const result: string[] = [];
  for (const raw of text.split(/\r\n|\r|\n/)) {
    const line = printable(font, raw, loss).trimEnd();
    if (line === "") {
      result.push("");
      continue;
    }
    const indent = /^\s*/.exec(line)?.[0] ?? "";
    let current = "";
    for (const word of line.trim().split(/\s+/)) {
      for (const piece of breakLong(font, size, word, width)) {
        const candidate =
          current === "" ? indent + piece : `${current} ${piece}`;
        if (
          current === "" ||
          font.widthOfTextAtSize(candidate, size) <= width
        ) {
          current = candidate;
        } else {
          result.push(current);
          current = piece;
        }
      }
    }
    result.push(current);
  }
  return result;
}

/** A word wider than the line is cut into pieces that fit. */
function breakLong(
  font: PDFFont,
  size: number,
  word: string,
  width: number,
): string[] {
  if (font.widthOfTextAtSize(word, size) <= width) return [word];
  const pieces: string[] = [];
  let current = "";
  for (const ch of word) {
    if (font.widthOfTextAtSize(current + ch, size) > width && current !== "") {
      pieces.push(current);
      current = ch;
    } else {
      current += ch;
    }
  }
  pieces.push(current);
  return pieces;
}

/** The text of a line as drawn: an option carries its mark as characters. */
function drawn(line: CopyLine): { text: string; bold: boolean; size: number } {
  switch (line.kind) {
    case "title":
      return { text: line.text, bold: true, size: TITLE_SIZE };
    case "heading":
      return { text: line.text, bold: true, size: HEADING_SIZE };
    case "body":
      return { text: line.text, bold: false, size: BODY_SIZE };
    case "option":
      return {
        text: `${line.marked ? "[X]" : "[ ]"} ${line.text}`,
        bold: line.marked,
        size: BODY_SIZE,
      };
    case "field":
      return {
        text: `${line.label}: ${line.text}`,
        bold: false,
        size: BODY_SIZE,
      };
  }
}

/** The PDF bytes of a signed copy. */
export async function renderReleaseCopy(
  content: ReleaseCopyContent,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fonts: Fonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
  };
  doc.setLanguage(content.language);

  let page = doc.addPage([PAGE.width, PAGE.height]);
  let y = PAGE.height - MARGIN;
  const loss: Loss = { lossy: false };
  const lines: readonly CopyLine[] = content.lines;
  const drawLines = (all: readonly CopyLine[]): void => {
    for (const line of all) {
      const { text, bold, size } = drawn(line);
      const font = bold ? fonts.bold : fonts.regular;
      const leading =
        line.kind === "body" || line.kind === "option" || line.kind === "field"
          ? BODY_LEADING
          : size + 6;
      if (line.kind === "heading") y -= 8;
      for (const row of wrap(font, size, text, TEXT_WIDTH, loss)) {
        if (y - leading < MARGIN) {
          page = doc.addPage([PAGE.width, PAGE.height]);
          y = PAGE.height - MARGIN;
        }
        y -= leading;
        if (row !== "") {
          page.drawText(row, { x: MARGIN, y, size, font, color: rgb(0, 0, 0) });
        }
      }
    }
  };
  drawLines(lines);
  if (loss.lossy) {
    drawLines([{ kind: "body", text: LOSSY_NOTE[content.language] }]);
  }
  return doc.save();
}
