import { describe, expect, it } from "vitest";
import {
  releaseCopyContent,
  type CopyLine,
  type ReleaseDocument,
} from "../src/index";

const rules = { version: "2", title: "Rules", markdown: "Rules body" };
const text = { version: "3", title: "Release", markdown: "Release body **x**" };

function release(extra: Partial<ReleaseDocument> = {}): ReleaseDocument {
  return {
    id: "r1",
    type: "release",
    bookingId: "b1",
    signer: { name: "Ann Lee", email: "ann@x.com", role: "client" },
    choice: "pet_only",
    partnerSharing: { share: true, partnerName: "Groomer Co" },
    rulesAccepted: true,
    signedAt: "2026-12-04T03:30:00.000Z",
    textVersion: "3",
    rulesTextVersion: "2",
    signedCopyBlob: "r1.pdf",
    changes: [],
    updatedAt: "2026-12-04T03:30:00.000Z",
    ...extra,
  };
}

const options = (lines: readonly CopyLine[]) =>
  lines.filter((l) => l.kind === "option");

describe.each(["en", "es"] as const)("F-15 AC-025 AC-028 copy (%s)", (lang) => {
  it("F-15 AC-025 holds the exact text, four choices with one marked", () => {
    const { lines } = releaseCopyContent(
      release(),
      { childrenFirstNames: [] },
      rules,
      text,
      lang,
    );
    expect(lines).toContainEqual({ kind: "body", text: text.markdown });
    const opts = options(lines);
    expect(opts).toHaveLength(5);
    const marked = opts
      .slice(0, 4)
      .filter((o) => o.kind === "option" && o.marked);
    expect(marked).toHaveLength(1);
    expect(opts[1]).toMatchObject({ marked: true });
  });

  it("F-15 AC-028 marks partner sharing as chosen with the name, or not", () => {
    const yes = options(
      releaseCopyContent(
        release(),
        { childrenFirstNames: [] },
        rules,
        text,
        lang,
      ).lines,
    )[4];
    expect(yes).toMatchObject({ marked: true });
    expect(JSON.stringify(yes)).toContain("Groomer Co");
    const no = options(
      releaseCopyContent(
        release({ partnerSharing: { share: false } }),
        { childrenFirstNames: [] },
        rules,
        text,
        lang,
      ).lines,
    )[4];
    expect(no).toMatchObject({ marked: false });
    expect(JSON.stringify(no)).not.toContain("Groomer");
  });

  it("F-15 AC-025 gives the date in Chicago time and both versions", () => {
    const { lines } = releaseCopyContent(
      release(),
      { childrenFirstNames: [] },
      rules,
      text,
      lang,
    );
    expect(lines.filter((l) => l.kind === "field").map((l) => l.text)).toEqual([
      "Ann Lee",
      "Ann Lee",
      lang === "en" ? "Client" : "Cliente",
      "2026-12-03",
      "3",
      "2",
    ]);
  });

  it("F-15 AC-028 adds the child line only for a parent or guardian", () => {
    const parent = release({
      signer: {
        name: "Ann Lee",
        email: "ann@x.com",
        role: "parent_or_guardian",
      },
    });
    const withChild = releaseCopyContent(
      parent,
      { childrenFirstNames: ["Mia", "Leo"] },
      rules,
      text,
      lang,
    ).lines;
    expect(JSON.stringify(withChild)).toContain("Mia, Leo");
    const without = releaseCopyContent(
      release(),
      { childrenFirstNames: ["Mia"] },
      rules,
      text,
      lang,
    ).lines;
    expect(JSON.stringify(without)).not.toContain("Mia");
  });

  it("F-15 AC-025 leaves the rules line out of an adult's copy", () => {
    const adult = release({
      signer: { name: "Bo Lee", email: "bo@x.com", role: "other_adult" },
    });
    const { lines } = releaseCopyContent(
      adult,
      { childrenFirstNames: ["Mia"] },
      rules,
      text,
      lang,
    );
    expect(lines.filter((l) => l.kind === "field")).toHaveLength(5);
    expect(JSON.stringify(lines)).not.toContain("Mia");
  });
});

describe("F-15 AC-028 languages", () => {
  it("F-15 AC-028 writes Spanish labels with accents", () => {
    const { lines } = releaseCopyContent(
      release(),
      { childrenFirstNames: [] },
      rules,
      text,
      "es",
    );
    expect(lines[0]).toEqual({ kind: "title", text: "Autorización de fotos" });
  });
});
