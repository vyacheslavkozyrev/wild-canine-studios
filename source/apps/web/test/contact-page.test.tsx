import { cleanup, within } from "@testing-library/react";
import { SERVICE_AREA, STUDIO, type StudioSettingsDocument } from "@wcs/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import ContactPage from "../app/[locale]/contact/page";
import { printsQuoteHref } from "../components/contact/contact";
import { loadContactText } from "../components/contact/contact-text";
import {
  launchStudio,
  setCatalogContent,
  setLaunchContent,
  setPageText,
} from "./content-helpers";
import { renderInLocale } from "./intl-helpers";

vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

afterEach(async () => {
  cleanup();
  await setLaunchContent();
});

const locales = ["en", "es"] as const;
type Locale = (typeof locales)[number];

const texts = {
  en: {
    eyebrow: "Contact",
    title: "Say hello",
    intro: "Questions about a session, prints or your gallery? Get in touch.",
    labels: ["Email", "Phone", "Instagram", "Where we shoot"],
    placeholder: "Placeholder: to be added",
    book: "Book a session",
    printsTitle: "Prints",
    printsText: "Prints are an optional add-on, quoted on request.",
    printsQuote: "Ask for a prints quote",
    subject: "Prints quote",
    prefix: "",
  },
  es: {
    eyebrow: "Contacto",
    title: "Escríbanos",
    intro:
      "¿Preguntas sobre una sesión, impresiones o su galería? Contáctenos.",
    labels: ["Correo", "Teléfono", "Instagram", "Dónde trabajamos"],
    placeholder: "Pendiente: se añadirá",
    book: "Reservar sesión",
    printsTitle: "Impresiones",
    printsText:
      "Las impresiones son un extra opcional, con cotización a pedido.",
    printsQuote: "Pedir cotización de impresiones",
    subject: "Cotización de impresiones",
    prefix: "/es",
  },
} as const;

// Sample settings with a phone and a handle (screen 10): not the studio's.
const sampleStudio: StudioSettingsDocument = {
  ...launchStudio,
  phone: "(555) 010-0199",
  instagramHandle: "sample.handle",
};

async function renderPage(locale: Locale) {
  const page = await ContactPage({ params: Promise.resolve({ locale }) });
  return renderInLocale(locale, page);
}

/** The contact page with these studio settings in the repositories. */
async function renderWithStudio(
  locale: Locale,
  studio: StudioSettingsDocument,
) {
  await setCatalogContent({ studio });
  return renderPage(locale);
}

/** The text of an element, its text nodes joined by a space (so the texts of
 * neighbouring elements stay apart), runs of white space made single. */
function textOf(element: Element): string {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    parts.push(node.textContent ?? "");
  }
  return parts.join(" ").replace(/\s+/g, " ");
}

/** The value shown beside a label of the details card. */
function valueOf(container: HTMLElement, label: string): HTMLElement {
  const term = [...container.querySelectorAll("dt")].find(
    (candidate) => candidate.textContent === label,
  );
  const value = term?.nextElementSibling;
  if (!(value instanceof HTMLElement)) throw new Error(`No value "${label}"`);
  return value;
}

describe("F-06 contact page", () => {
  it.each(locales)(
    "F-06 AC-020 shows in %s the eyebrow, the heading and the intro of the contact file",
    async (locale) => {
      const { container } = await renderPage(locale);
      const t = texts[locale];
      expect(within(container).getByText(t.eyebrow)).toBeTruthy();
      expect(
        within(container).getByRole("heading", { level: 1 }).textContent,
      ).toBe(t.title);
      expect(textOf(container)).toContain(t.intro);
    },
  );

  it.each(locales)(
    "F-06 AC-020 shows in %s the email as a mailto: link from the studio settings",
    async (locale) => {
      const { container } = await renderPage(locale);
      const email = within(
        valueOf(container, texts[locale].labels[0]),
      ).getByRole("link", { name: STUDIO.email });
      expect(email.getAttribute("href")).toBe(`mailto:${STUDIO.email}`);
    },
  );

  it.each(locales)(
    "F-06 AC-020 shows in %s the phone and Instagram as labelled placeholders with the launch settings",
    async (locale) => {
      const { container } = await renderPage(locale);
      const t = texts[locale];
      expect(
        [...container.querySelectorAll("dt")].map((term) => term.textContent),
      ).toEqual(t.labels);
      [t.labels[1], t.labels[2]].forEach((label) => {
        const value = valueOf(container, label);
        expect(value.textContent).toBe(t.placeholder);
        expect(value.querySelector("a")).toBeNull();
      });
    },
  );

  it.each(locales)(
    "F-06 AC-020 shows in %s a set phone as a tel: link and a set handle as a link to the Instagram profile",
    async (locale) => {
      const { container } = await renderWithStudio(locale, sampleStudio);
      const t = texts[locale];
      const phone = within(valueOf(container, t.labels[1])).getByRole("link", {
        name: "(555) 010-0199",
      });
      expect(phone.getAttribute("href")).toBe("tel:5550100199");
      const handle = within(valueOf(container, t.labels[2])).getByRole("link", {
        name: "@sample.handle",
      });
      expect(handle.getAttribute("href")).toBe(
        "https://www.instagram.com/sample.handle/",
      );
      expect(textOf(container)).not.toContain(t.placeholder);
    },
  );

  it.each(locales)(
    "F-06 AC-020 shows in %s the service area statement from core",
    async (locale) => {
      const { container } = await renderPage(locale);
      expect(valueOf(container, texts[locale].labels[3]).textContent).toBe(
        SERVICE_AREA.statement[locale],
      );
    },
  );

  it.each(locales)(
    "F-06 AC-020 links in %s Book a session to the booking page",
    async (locale) => {
      const { container } = await renderPage(locale);
      const t = texts[locale];
      expect(
        within(container)
          .getByRole("link", { name: t.book })
          .getAttribute("href"),
      ).toBe(`${t.prefix}/book`);
    },
  );

  it.each(locales)(
    "F-06 AC-020 shows in %s the prints card with a prints quote mailto: link with a subject in the page's language",
    async (locale) => {
      const { container } = await renderPage(locale);
      const t = texts[locale];
      const prints = within(container).getByRole("region", {
        name: t.printsTitle,
      });
      expect(textOf(prints)).toContain(t.printsText);
      const quote = within(prints).getByRole("link", { name: t.printsQuote });
      expect(quote.getAttribute("href")).toBe(
        `mailto:${STUDIO.email}?subject=${encodeURIComponent(t.subject)}`,
      );
    },
  );

  it("F-06 AC-020 encodes the prints quote subject in the mailto: link", () => {
    expect(printsQuoteHref("a@b.test", "Cotización de impresiones")).toBe(
      "mailto:a@b.test?subject=Cotizaci%C3%B3n%20de%20impresiones",
    );
  });
});

describe("F-06 no invented studio details", () => {
  it.each(locales)(
    "F-06 AC-021 shows in %s no phone number, handle, street address or ZIP code with the launch settings",
    async (locale) => {
      const { container } = await renderPage(locale);
      const text = textOf(container);
      expect(text).not.toMatch(/\(?\d{3}[\s.)-]*\d{3}[\s.-]*\d{4}/);
      expect(text.replaceAll(STUDIO.email, "")).not.toContain("@");
      expect(text).not.toMatch(/instagram\.com/i);
      expect(text).not.toMatch(/\b\d{5}(?:-\d{4})?\b/);
      expect(text).not.toMatch(
        /\d+\s+\w+\s+(Street|St\.|Avenue|Ave\.|Road|Rd\.|Drive|Dr\.|Lane|Ln\.|Calle)/i,
      );
      const hrefs = [...container.querySelectorAll("a")].map(
        (link) => link.getAttribute("href") ?? "",
      );
      expect(hrefs.filter((href) => /^(tel:|https?:)/.test(href))).toEqual([]);
    },
  );

  it.each(locales)(
    "F-06 AC-021 shows in %s only the phone and handle of the studio settings",
    async (locale) => {
      const { container } = await renderWithStudio(locale, sampleStudio);
      const text = textOf(container);
      expect(text.match(/\(?\d{3}[\s.)-]*\d{3}[\s.-]*\d{4}/g)).toEqual([
        "(555) 010-0199",
      ]);
      expect(text.replaceAll(STUDIO.email, "").match(/@[\w.]+/g)).toEqual([
        "@sample.handle",
      ]);
      expect(text).not.toMatch(/\b\d{5}(?:-\d{4})?\b/);
    },
  );
});

describe("F-07 contact text from the database", () => {
  it("F-07 AC-015 F-06 AC-020 reads the heading, the intro and the prints card", async () => {
    await setPageText(
      "contact",
      "en",
      () => "# Hello\n\nWrite to us.\n\n## Prints\n\nAsk for a quote.",
    );
    expect(await loadContactText("en")).toEqual({
      title: "Hello",
      intro: "Write to us.",
      prints: { title: "Prints", text: "Ask for a quote." },
    });
  });

  it.each([
    ["no section", "# Hello\n\nWrite to us."],
    [
      "two sections",
      "# Hello\n\nWrite to us.\n\n## Prints\n\nQuote.\n\n## More\n\nMore.",
    ],
  ])(
    "F-07 AC-015 F-06 AC-020 rejects a contact text with %s, naming its file",
    async (_, contact) => {
      await setPageText("contact", "en", () => contact);
      await expect(loadContactText("en")).rejects.toThrow(
        'en/contact.md: the file needs exactly one "## " section, the prints card',
      );
    },
  );

  it.each(locales)(
    "F-07 AC-015 shows in %s the contact text of the repository, not the launch one",
    async (locale) => {
      const t = texts[locale];
      await setPageText("contact", locale, (launch) =>
        launch
          .replace(/^# .*$/m, "# Another contact heading")
          .replace(t.printsText, "Another prints text."),
      );
      const { container } = await renderPage(locale);
      expect(container.querySelector("h1")?.textContent).toBe(
        "Another contact heading",
      );
      const text = container.textContent ?? "";
      expect(text).toContain("Another prints text.");
      expect(text).not.toContain(t.printsText);
    },
  );

  it("F-07 AC-015 F-05 AC-022 answers not found for a language the site does not have", async () => {
    await expect(
      ContactPage({ params: Promise.resolve({ locale: "fr" }) }),
    ).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
  });
});
