import { inflateSync } from "node:zlib";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import type { CopyLine, ReleaseCopyContent } from "@wcs/core";
import { renderReleaseCopy } from "../src/release/render-pdf";

// pdf-lib writes each page's content as a deflated stream of hex strings in the
// standard fonts' WinAnsi encoding; this reads the text back.
const WIN_ANSI_EXTRA: Record<number, string> = { 0x97: "—", 0x96: "–" };

function extractText(bytes: Uint8Array): string[] {
  const raw = Buffer.from(bytes).toString("latin1");
  const rows: string[] = [];
  const re = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  for (const m of raw.matchAll(re)) {
    let content: string;
    try {
      content = inflateSync(Buffer.from(m[1] ?? "", "latin1")).toString(
        "latin1",
      );
    } catch {
      continue;
    }
    for (const h of content.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)) {
      const hex = h[1] ?? "";
      let s = "";
      for (let i = 0; i < hex.length; i += 2) {
        const code = parseInt(hex.slice(i, i + 2), 16);
        s += WIN_ANSI_EXTRA[code] ?? String.fromCharCode(code);
      }
      rows.push(s);
    }
  }
  return rows;
}

function content(language: "en" | "es", lines: CopyLine[]): ReleaseCopyContent {
  return { language, lines };
}

const EN = content("en", [
  { kind: "title", text: "Photo release" },
  { kind: "heading", text: "Release text" },
  { kind: "body", text: "First line.\n\nSecond line with **bold**." },
  { kind: "option", text: "Private", marked: false },
  { kind: "option", text: "Portfolio only", marked: true },
  { kind: "field", label: "Signed by", text: "Ann Lee" },
]);

describe("F-15 renderReleaseCopy", () => {
  it("F-15 AC-025 draws a valid one-page PDF with every line", async () => {
    const bytes = await renderReleaseCopy(EN);
    expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    const text = extractText(bytes);
    expect(text).toContain("Photo release");
    expect(text).toContain("First line.");
    expect(text).toContain("Second line with **bold**.");
    expect(text).toContain("Signed by: Ann Lee");
  });

  it("F-15 AC-028 marks the chosen option and no other", async () => {
    const text = extractText(await renderReleaseCopy(EN));
    expect(text).toContain("[X] Portfolio only");
    expect(text).toContain("[ ] Private");
    expect(text.filter((t) => t.startsWith("[X]"))).toHaveLength(1);
  });

  it("F-15 AC-025 keeps the accented Spanish characters", async () => {
    const text = extractText(
      await renderReleaseCopy(
        content("es", [
          { kind: "title", text: "Autorización de fotos" },
          {
            kind: "field",
            label: "Calidad",
            text: "Padre, madre o tutor legal ¿Sí? ñ",
          },
        ]),
      ),
    );
    expect(text).toContain("Autorización de fotos");
    expect(text).toContain("Calidad: Padre, madre o tutor legal ¿Sí? ñ");
  });

  it("F-15 AC-025 wraps long text and continues on new pages", async () => {
    const long = Array.from({ length: 1500 }, (_, i) => `word${i}`).join(" ");
    const bytes = await renderReleaseCopy(
      content("en", [{ kind: "body", text: long }]),
    );
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(1);
    expect(extractText(bytes).join(" ")).toBe(long);
  });

  it("F-15 AC-025 cuts a word wider than the page and draws a character outside the font as ?", async () => {
    const bytes = await renderReleaseCopy(
      content("en", [
        { kind: "body", text: "x".repeat(300) },
        { kind: "field", label: "Name", text: "李" },
      ]),
    );
    const text = extractText(bytes);
    expect(text.join("")).toContain("x".repeat(300));
    expect(text.length).toBeGreaterThan(2);
    expect(text).toContain("Name: ?");
    expect(text.join(" ")).toContain("could not be drawn");
  });

  it("F-15 AC-025 draws an accented letter outside the font without its accent and adds no note", async () => {
    const text = extractText(
      await renderReleaseCopy(
        content("en", [{ kind: "field", label: "Name", text: "Ćirić" }]),
      ),
    );
    expect(text).toContain("Name: Ciric");
    expect(text.join(" ")).not.toContain("could not be drawn");
  });

  it("F-15 AC-028 adds the note in Spanish for a Spanish copy", async () => {
    const text = extractText(
      await renderReleaseCopy(
        content("es", [{ kind: "field", label: "Nombre", text: "李" }]),
      ),
    );
    expect(text.join(" ")).toContain("no pudieron dibujarse");
  });
});
