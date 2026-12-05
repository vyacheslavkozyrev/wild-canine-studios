import { cleanup, screen } from "@testing-library/react";
import { STUDIO } from "@wcs/core";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import BookPage from "../app/[locale]/book/page";
import { pageAlternates, siteUrl } from "../site/metadata";
import { homePage } from "../site/pages";
import { instagramHref, phoneHref } from "../site/studio-links";
import { renderInLocale } from "./intl-helpers";

vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

afterEach(cleanup);

const webDir = join(dirname(fileURLToPath(import.meta.url)), "..");

// The code and the written text of the pages: components, pages, site helpers,
// the content files and the message files (tests, build output and
// dependencies left out).
const scannedFolders = [
  "app",
  "components",
  "site",
  "content",
  "i18n",
  "messages",
];
const scannedFile = /\.(ts|tsx|md|json)$/;

function filesUnder(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return filesUnder(path);
    return scannedFile.test(entry.name) ? [path] : [];
  });
}

const scanned: readonly (readonly [string, string])[] = scannedFolders
  .flatMap((folder) => filesUnder(join(webDir, folder)))
  .map((file) => [
    relative(webDir, file).split(sep).join("/"),
    readFileSync(file, "utf8"),
  ]);

/** The paths of the files whose text contains the pattern. */
function filesWriting(
  pattern: RegExp,
  files: readonly (readonly [string, string])[] = scanned,
): string[] {
  return files.filter(([, text]) => pattern.test(text)).map(([path]) => path);
}

const studioEmail = new RegExp(STUDIO.email.replace(/[.@]/g, "\\$&"), "i");
const mailtoAddress = /mailto:[^$`"'{\s]/;
const phoneNumber = /\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4}/;
const streetAddress =
  /\d+\s+\w+\s+(Street|St\.|Avenue|Ave\.|Road|Rd\.|Drive|Dr\.|Lane|Ln\.|Calle)\b/i;
const instagramAddress = /instagram\.com/i;

describe("F-06 studio settings in the frame", () => {
  it("F-06 AC-019 the scan reads the pages, components and content files", () => {
    const paths = scanned.map(([path]) => path);
    expect(paths).toContain("components/footer/footer.tsx");
    expect(paths).toContain("app/[locale]/book/page.tsx");
    expect(paths).toContain("site/metadata.ts");
    expect(paths).toContain("messages/en.json");
    expect(paths).toContain("messages/es.json");
  });

  it("F-06 AC-019 no component, page, content or message file writes the email address", () => {
    expect(filesWriting(studioEmail)).toEqual([]);
    expect(filesWriting(mailtoAddress)).toEqual([]);
  });

  it("F-06 AC-019 AC-021 the scan finds a detail written in a file", () => {
    const sample = [
      ["ok.tsx", "<a href={`mailto:${STUDIO.email}`}>"],
      ["email.tsx", '<a href="mailto:info@wildcaninestudios.com">'],
      ["text.md", "Write to info@wildcaninestudios.com."],
      ["phone.md", "Call (555) 010-0199."],
      ["street.md", "Visit 12 Main Street."],
      ["insta.tsx", '<a href="https://instagram.com/someone">'],
    ] as const;
    expect(filesWriting(studioEmail, sample)).toEqual(["email.tsx", "text.md"]);
    expect(filesWriting(mailtoAddress, sample)).toEqual(["email.tsx"]);
    expect(filesWriting(phoneNumber, sample)).toEqual(["phone.md"]);
    expect(filesWriting(streetAddress, sample)).toEqual(["street.md"]);
    expect(filesWriting(instagramAddress, sample)).toEqual(["insta.tsx"]);
  });

  it("F-06 AC-021 no component, page, content or message file writes a phone number, street address or Instagram address", () => {
    expect(filesWriting(phoneNumber)).toEqual([]);
    expect(filesWriting(streetAddress)).toEqual([]);
    // The one place that builds a profile link from the settings' handle.
    expect(filesWriting(instagramAddress)).toEqual(["site/studio-links.ts"]);
  });

  it("F-06 AC-019 the site address of the page metadata comes from the studio settings", () => {
    expect(siteUrl).toBe(STUDIO.siteUrl);
    expect(pageAlternates(homePage).en).toBe(`${STUDIO.siteUrl}/`);
  });

  it.each(["en", "es"] as const)(
    "F-06 AC-019 the booking page in %s links the email of the studio settings",
    async (locale) => {
      renderInLocale(
        locale,
        await BookPage({ params: Promise.resolve({ locale }) }),
      );
      const link = screen.getByRole("link", { name: STUDIO.email });
      expect(link.getAttribute("href")).toBe(`mailto:${STUDIO.email}`);
    },
  );

  it.each([
    ["(555) 010-0199", "tel:5550100199"],
    ["+1 555 010 0199", "tel:+15550100199"],
    ["555.010.0199", "tel:5550100199"],
  ])("F-06 AC-019 the phone %s links as %s", (phone, href) => {
    expect(phoneHref(phone)).toBe(href);
  });

  it.each([
    ["sample.handle", "https://www.instagram.com/sample.handle/"],
    ["wild_canine", "https://www.instagram.com/wild_canine/"],
  ])("F-06 AC-019 the handle %s links to %s", (handle, href) => {
    expect(instagramHref(handle)).toBe(href);
  });
});
