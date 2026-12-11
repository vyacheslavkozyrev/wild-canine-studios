import { cleanup, screen } from "@testing-library/react";
import { STUDIO, type StudioSettingsDocument } from "@wcs/core";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import BookPage from "../app/[locale]/book/page";
import ContactPage from "../app/[locale]/contact/page";
import LocaleLayout from "../app/[locale]/layout";
import HomePage from "../app/[locale]/page";
import GlobalError from "../app/global-error";
import sitemap from "../app/sitemap";
import { ContentReadError, setContentRepositories } from "../site/content";
import { pageMetadata } from "../site/metadata";
import { homePage } from "../site/pages";
import { instagramHref, phoneHref } from "../site/studio-links";
import { failingRead, launchStudio, setLaunchContent } from "./content-helpers";
import { renderInFrame } from "./frame-helpers";
import { renderInLocale } from "./intl-helpers";

const route = vi.hoisted(() => ({ locale: "en" }));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useParams: () => ({ locale: route.locale }),
  usePathname: () => "/",
  useRouter: () => ({ refresh: () => undefined }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await setLaunchContent();
});

const webDir = join(dirname(fileURLToPath(import.meta.url)), "..");

// The code and the written text of the pages: components, pages, site helpers
// and the message files (tests, build output and dependencies left out).
const scannedFolders = ["app", "components", "site", "i18n", "messages"];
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

  it.each(["en", "es"] as const)(
    "F-06 AC-019 the booking page's error in %s links the email of the studio settings",
    async (locale) => {
      const launch = await setLaunchContent();
      setContentRepositories({
        ...launch,
        ...failingRead("services", "unavailable"),
      });
      renderInLocale(
        locale,
        await BookPage({
          params: Promise.resolve({ locale }),
          searchParams: Promise.resolve({}),
        }),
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

// Settings in the database that differ from every launch value.
const other: StudioSettingsDocument = {
  ...launchStudio,
  email: "hello@other.example",
  phone: "(555) 010-0123",
  instagramHandle: "other.handle",
  siteUrl: "https://other.example",
  serviceArea: {
    ...launchStudio.serviceArea,
    statement: { en: "Other area.", es: "Otra zona." },
  },
};

async function storeOther() {
  await (await setLaunchContent()).studioSettings.put(other);
}

describe("F-07 studio settings from the database", () => {
  it.each(["en", "es"] as const)(
    "F-07 AC-015 the footer, home, contact and booking pages in %s show the repository's settings",
    async (locale) => {
      await storeOther();
      const params = Promise.resolve({ locale });
      const pages = [
        () => HomePage({ params }),
        () => ContactPage({ params }),
        () => BookPage({ params, searchParams: Promise.resolve({}) }),
      ];
      for (const read of pages) {
        const page = await read();
        const { container } = await renderInFrame(locale, page);
        const html = container.innerHTML;
        expect(html).toContain("mailto:hello@other.example");
        expect(html).toContain("tel:5550100123");
        expect(html).toContain(instagramHref("other.handle"));
        expect(html).toContain(other.serviceArea.statement[locale]);
        expect(html).not.toContain(launchStudio.email);
        expect(html).not.toContain(launchStudio.serviceArea.statement[locale]);
        cleanup();
      }
    },
  );

  it("F-07 AC-015 the structured data, metadata and sitemap use the repository's site address", async () => {
    await storeOther();
    const home = await HomePage({ params: Promise.resolve({ locale: "en" }) });
    const script = renderInLocale("en", home).container.querySelector("script");
    expect(JSON.parse(script?.textContent ?? "")).toMatchObject({
      url: "https://other.example",
      email: "hello@other.example",
      telephone: "(555) 010-0123",
    });
    const metadata = await pageMetadata(homePage, "es");
    expect(metadata.alternates?.canonical).toBe("https://other.example/es");
    for (const { url } of await sitemap()) {
      expect(url).toMatch(/^https:\/\/other\.example\//);
    }
  });

  it("F-07 AC-020 a failed read of the settings fails the locale layout, not a blank footer", async () => {
    const repositories = await setLaunchContent();
    vi.spyOn(repositories.studioSettings, "get").mockResolvedValue({
      ok: false,
      error: { code: "unavailable", documentType: "studioSettings" },
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const params = Promise.resolve({ locale: "es" });
    await expect(LocaleLayout({ children: null, params })).rejects.toThrow(
      ContentReadError,
    );
  });

  it.each([
    ["en", "Something went wrong", 'href="/"'],
    ["es", "Algo salió mal", 'href="/es"'],
  ])(
    "F-07 AC-020 the global error page answers in %s with the site's error texts",
    (locale, title, home) => {
      route.locale = locale;
      const html = renderToStaticMarkup(<GlobalError />);
      expect(html).toContain(`<html lang="${locale}"`);
      expect(html).toContain(`<h1>${title}</h1>`);
      expect(html).toContain(home);
    },
  );
});
