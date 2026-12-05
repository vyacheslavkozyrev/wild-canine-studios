import { cleanup, within } from "@testing-library/react";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  SERVICE_AREA,
  type PricingSettings,
} from "@wcs/core";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import AboutPage from "../app/[locale]/about/page";
import FaqPage from "../app/[locale]/faq/page";
import { Faq, PREPARE_ID } from "../components/text-page/faq";
import {
  loadAboutText,
  loadFaqText,
  parseTextPage,
} from "../components/text-page/text-page-text";
import {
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
    aboutEyebrow: "About",
    aboutTitle: "Hi, I'm Timofey",
    facts: [
      "part-time pet photography business",
      "based in Buffalo Grove",
      "I come to you",
      "calm handling",
      "fast delivery, with your gallery ready within 7 days",
    ],
    story: "Placeholder: Timofey's story, to be added",
    invented: /\byears?\b|award|clients?\b|partner/i,
    faqEyebrow: "FAQ",
    faqTitle: "Good questions",
    questions: [
      "Where do sessions take place?",
      "How do I book?",
      "What are the safety rules?",
      "How does the deposit work? Can I reschedule?",
      "When will I get my photos?",
      "How long is my gallery open?",
      "Are raw files included?",
      "Can I print and share my photos?",
      "Something else?",
    ],
    prepareLink: "What to prepare for the session ↓",
    prepareTitle: "What to prepare for the session",
    bookingForm: "booking form",
    rules: "session rules and safety",
    gallery: "gallery and download rules",
    book: "Book a session",
    values: {
      deposit: (amount: string) => `pay the ${amount} deposit`,
      depositRules: (amount: string) => `The ${amount} deposit counts`,
      delivery: (days: number) => `Within ${String(days)} days of the session`,
      gallery: (days: number) => `${String(days)} days. Choose, pay`,
      restoring: (amount: string) => `restored on request for ${amount}`,
      extraPhoto: (amount: string) => `buy at ${amount} each`,
      radius: (miles: number) => `up to ${String(miles)} miles`,
      minutes: (list: string) => `your service: ${list} minutes, plus`,
    },
    prefix: "",
  },
  es: {
    aboutEyebrow: "Acerca de",
    aboutTitle: "Hola, soy Timofey",
    facts: [
      "negocio de fotografía de mascotas a tiempo parcial",
      "con base en Buffalo Grove",
      "Voy a donde usted esté",
      "un trato tranquilo",
      "una entrega rápida, con su galería lista en un plazo de 7 días",
    ],
    story: "Pendiente: la historia de Timofey, se añadirá",
    invented: /\baños?\b|premio|clientes?\b|socio/i,
    faqEyebrow: "Preguntas frecuentes",
    faqTitle: "Buenas preguntas",
    questions: [
      "¿Dónde son las sesiones?",
      "¿Cómo reservo?",
      "¿Cuáles son las reglas de seguridad?",
      "¿Cómo funciona el depósito? ¿Puedo cambiar la fecha?",
      "¿Cuándo recibiré mis fotos?",
      "¿Cuánto tiempo está abierta mi galería?",
      "¿Se incluyen los archivos sin editar (RAW)?",
      "¿Puedo imprimir y compartir mis fotos?",
      "¿Algo más?",
    ],
    prepareLink: "Qué preparar para la sesión ↓",
    prepareTitle: "Qué preparar para la sesión",
    bookingForm: "formulario de reserva",
    rules: "reglas de la sesión y seguridad",
    gallery: "reglas de la galería y descargas",
    book: "Reservar sesión",
    values: {
      deposit: (amount: string) => `pagar el depósito de ${amount}`,
      depositRules: (amount: string) => `El depósito de ${amount} se descuenta`,
      delivery: (days: number) => `En un plazo de ${String(days)} días`,
      gallery: (days: number) => `${String(days)} días. Elija, pague`,
      restoring: (amount: string) => `restaurarse a pedido por ${amount}`,
      extraPhoto: (amount: string) => `compre a ${amount} cada una`,
      radius: (miles: number) => `hasta ${String(miles)} millas`,
      minutes: (list: string) => `su servicio: ${list} minutos, más`,
    },
    prefix: "/es",
  },
} as const;

const email = "info@wildcaninestudios.com";

async function renderAbout(locale: Locale) {
  const page = await AboutPage({ params: Promise.resolve({ locale }) });
  return renderInLocale(locale, page);
}

async function renderFaq(locale: Locale) {
  const page = await FaqPage({ params: Promise.resolve({ locale }) });
  return renderInLocale(locale, page);
}

/** The text of an element with runs of white space made single. */
function textOf(element: Element): string {
  return (element.textContent ?? "").replace(/\s+/g, " ");
}

/** The question sections of the FAQ, in the page's order. */
function questionsOf(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>("section")].filter(
    (section) => section.getAttribute("aria-labelledby") !== PREPARE_ID,
  );
}

function answerOf(container: HTMLElement, question: string): HTMLElement {
  const section = questionsOf(container).find(
    (candidate) => candidate.querySelector("h2")?.textContent === question,
  );
  if (section === undefined) throw new Error(`No question "${question}"`);
  return section;
}

describe("F-06 About page", () => {
  it.each(locales)(
    "F-06 AC-015 shows in %s the heading and the factual text of the about file",
    async (locale) => {
      const { container } = await renderAbout(locale);
      const t = texts[locale];
      expect(
        within(container).getByRole("heading", { level: 1 }).textContent,
      ).toBe(t.aboutTitle);
      expect(within(container).getByText(t.aboutEyebrow)).toBeTruthy();
      const text = textOf(container);
      t.facts.forEach((fact) => {
        expect(text).toContain(fact);
      });
    },
  );

  it.each(locales)(
    "F-06 AC-015 shows in %s the labelled placeholder for the owner's story and a Book a session link",
    async (locale) => {
      const { container } = await renderAbout(locale);
      const t = texts[locale];
      const placeholder = container.querySelector('[data-mark="placeholder"]');
      expect(placeholder?.textContent).toBe(t.story);
      expect(
        within(container)
          .getByRole("link", { name: t.book })
          .getAttribute("href"),
      ).toBe(`${t.prefix}/book`);
    },
  );

  it.each(locales)(
    "F-06 AC-015 shows in %s no years of experience, awards, clients or partners",
    async (locale) => {
      const { container } = await renderAbout(locale);
      const text = textOf(container);
      expect(text).not.toMatch(texts[locale].invented);
      // The only number on the page is the delivery period of the catalog.
      expect(text.match(/\d+/g)).toEqual([
        String(DEFAULT_PRICING_SETTINGS.deliveryDays),
      ]);
    },
  );

  it("F-06 AC-015 the check for invented claims finds one", () => {
    expect("Ten years of experience").toMatch(texts.en.invented);
    expect("Diez años de experiencia").toMatch(texts.es.invented);
  });
});

describe("F-06 FAQ page", () => {
  it.each(locales)(
    "F-06 AC-016 shows in %s every question of the FAQ file in order, each a heading followed by its answer",
    async (locale) => {
      const { container } = await renderFaq(locale);
      const t = texts[locale];
      expect(
        within(container).getByRole("heading", { level: 1 }).textContent,
      ).toBe(t.faqTitle);
      expect(within(container).getByText(t.faqEyebrow)).toBeTruthy();
      const sections = questionsOf(container);
      expect(
        sections.map((section) => section.firstElementChild?.tagName),
      ).toEqual(t.questions.map(() => "H2"));
      expect(
        sections.map((section) => section.querySelector("h2")?.textContent),
      ).toEqual(t.questions);
      sections.forEach((section) => {
        const answer = section.querySelector("h2")?.nextElementSibling;
        expect(textOf(answer ?? section).trim()).not.toBe("");
      });
    },
  );

  it.each(locales)(
    "F-06 AC-016 the FAQ in %s hides no answer: no accordion, no hidden element",
    async (locale) => {
      const { container } = await renderFaq(locale);
      expect(
        container.querySelectorAll("details, [hidden], [aria-hidden='true']"),
      ).toHaveLength(0);
    },
  );

  it.each(locales)(
    "F-06 AC-016 the last question in %s links to the studio email",
    async (locale) => {
      const { container } = await renderFaq(locale);
      const last = texts[locale].questions.at(-1) ?? "";
      expect(
        within(answerOf(container, last))
          .getByRole("link", { name: email })
          .getAttribute("href"),
      ).toBe(`mailto:${email}`);
    },
  );

  it.each(locales)(
    "F-06 AC-017 ends in %s with What to prepare, a level-two heading with the id prepare, linked from the top",
    async (locale) => {
      const { container } = await renderFaq(locale);
      const t = texts[locale];
      const heading = container.querySelector(`#${PREPARE_ID}`);
      expect(heading?.tagName).toBe("H2");
      expect(heading?.textContent).toBe(t.prepareTitle);
      const headings = [...container.querySelectorAll("h2")];
      expect(headings.at(-1)).toBe(heading);
      expect(heading?.closest("section")?.querySelectorAll("li")).toHaveLength(
        5,
      );
      expect(
        within(container)
          .getByRole("link", { name: t.prepareLink })
          .getAttribute("href"),
      ).toBe(`#${PREPARE_ID}`);
    },
  );

  it("F-06 AC-017 the prepare heading keeps a scroll margin of the sticky header's height", () => {
    const css = readFileSync(
      join(process.cwd(), "components", "text-page", "text-page.module.css"),
      "utf8",
    );
    const margins = [
      ...css.matchAll(/\.prepareTitle\s*\{[^}]*scroll-margin-top:\s*([^;]+);/g),
    ].map((match) => match[1]);
    expect(margins).toEqual([
      "clamp(64px, calc(55.75px + 2.116vw), 72px)",
      "76px",
    ]);
  });

  it.each(locales)(
    "F-06 AC-018 links in %s the safety answer to the session rules, the printing answer to the gallery rules and the booking answer to the booking page",
    async (locale) => {
      const { container } = await renderFaq(locale);
      const t = texts[locale];
      const linkIn = (index: number, name: string) =>
        within(answerOf(container, t.questions[index] ?? ""))
          .getByRole("link", { name })
          .getAttribute("href");
      expect(linkIn(1, t.bookingForm)).toBe(`${t.prefix}/book`);
      expect(linkIn(2, t.rules)).toBe(`${t.prefix}/policies/rules`);
      expect(linkIn(7, t.gallery)).toBe(`${t.prefix}/policies/gallery`);
    },
  );

  const otherSettings: PricingSettings = {
    ...DEFAULT_PRICING_SETTINGS,
    depositCents: 3500,
    extraPhotoCents: 1250,
    restoringFeeCents: 4000,
    deliveryDays: 9,
    galleryWindowDays: 45,
  };

  it.each([
    [
      "en" as const,
      DEFAULT_PRICING_SETTINGS,
      ["$20", "$20", 7, 60, "$20", "$10"],
    ],
    [
      "es" as const,
      DEFAULT_PRICING_SETTINGS,
      ["$20", "$20", 7, 60, "$20", "$10"],
    ],
    ["en" as const, otherSettings, ["$35", "$35", 9, 45, "$40", "$12.50"]],
    ["es" as const, otherSettings, ["$35", "$35", 9, 45, "$40", "$12.50"]],
  ] as const)(
    "F-06 AC-018 the FAQ in %s states the catalog's deposit, delivery, gallery days, restoring fee and extra photo price (%#)",
    async (locale, settings, expected) => {
      await setCatalogContent({ pricing: settings });
      const { container } = renderInLocale(
        locale,
        <Faq text={await loadFaqText(locale)} />,
      );
      const v = texts[locale].values;
      const [deposit, depositRules, delivery, gallery, restoring, extra] =
        expected;
      const text = textOf(container);
      expect(text).toContain(v.deposit(deposit));
      expect(text).toContain(v.depositRules(depositRules));
      expect(text).toContain(v.delivery(delivery));
      expect(text).toContain(v.gallery(gallery));
      expect(text).toContain(v.restoring(restoring));
      expect(text).toContain(v.extraPhoto(extra));
    },
  );

  it.each([
    ["en" as const, "20, 45, or 60", "30, 90, or 120"],
    ["es" as const, "20, 45 o 60", "30, 90 o 120"],
  ])(
    "F-06 AC-018 What to prepare in %s states the session lengths of the catalog's services, never the launch lengths",
    async (locale, launchList, otherList) => {
      const v = texts[locale].values;
      const launch = renderInLocale(
        locale,
        <Faq text={await loadFaqText(locale)} />,
      );
      expect(textOf(launch.container)).toContain(v.minutes(launchList));
      cleanup();
      const other = LAUNCH_SERVICES.map((service, index) => ({
        ...service,
        sessionMinutes: [30, 90, 120][index] ?? 30,
      }));
      await setCatalogContent({ services: other });
      const { container } = renderInLocale(
        locale,
        <Faq text={await loadFaqText(locale)} />,
      );
      const prepare = container.querySelector(`#${PREPARE_ID}`)?.parentElement;
      const text = textOf(prepare ?? container);
      expect(text).toContain(v.minutes(otherList));
      expect(text).not.toMatch(/\b(20|45|60)\b/);
    },
  );

  it.each(locales)(
    "F-06 AC-018 the FAQ in %s states the radius of the service area",
    async (locale) => {
      const { container } = await renderFaq(locale);
      expect(textOf(container)).toContain(
        texts[locale].values.radius(SERVICE_AREA.radiusMiles),
      );
    },
  );
});

describe("F-06 text page files", () => {
  it("F-06 AC-016 splits a file into its heading, its intro and its sections", () => {
    const text = parseTextPage(
      [
        "# Title",
        "",
        "Intro.",
        "",
        "## One?",
        "",
        "Yes.",
        "## Two?",
        "No.",
      ].join("\n"),
    );
    expect(text).toEqual({
      title: "Title",
      intro: "Intro.",
      sections: [
        { title: "One?", text: "Yes." },
        { title: "Two?", text: "No." },
      ],
    });
  });

  it.each([
    [
      "no level-one heading",
      ["Intro."],
      'the file must start with a "# " heading',
    ],
    [
      "no intro",
      ["# Title", "", "## One?", "Yes."],
      'the text under the "# " heading is empty',
    ],
    [
      "a section with no text",
      ["# Title", "Intro.", "## One?", ""],
      'the section "One?" has no text',
    ],
    [
      "a second level-one heading",
      ["# Title", "Intro.", "# Again"],
      'only the first line may be a "# " heading',
    ],
    [
      "a level-three heading",
      ["# Title", "Intro.", "### Detail"],
      'only the first line may be a "# " heading',
    ],
  ])(
    "F-06 AC-016 rejects a file with %s, naming the file",
    (_, lines, message) => {
      expect(() => parseTextPage(lines.join("\n"), "en/faq.md")).toThrow(
        `en/faq.md: ${message}`,
      );
    },
  );

  it("F-07 AC-015 F-06 AC-015 rejects an about text with sections, naming its file", async () => {
    await setPageText(
      "about",
      "en",
      () => "# About\n\nText.\n\n## More\n\nMore.",
    );
    await expect(loadAboutText("en")).rejects.toThrow(
      'en/about.md: the file may have no "## " sections',
    );
  });

  it("F-07 AC-015 F-06 AC-016 rejects a FAQ text with no questions, naming its file", async () => {
    await setPageText("faq", "en", () => "# FAQ\n\nIntro.");
    await expect(loadFaqText("en")).rejects.toThrow(
      'en/faq.md: the FAQ needs "## " questions',
    );
  });

  it("F-07 AC-015 F-06 AC-017 rejects a prepare text with sections, naming its file", async () => {
    await setPageText(
      "prepare",
      "en",
      () => "# Prepare\n\n- Treats.\n\n## More\n\nMore.",
    );
    await expect(loadFaqText("en")).rejects.toThrow(
      'en/prepare.md: the file may have no "## " sections',
    );
  });
});

describe("F-07 About and FAQ texts from the database", () => {
  it.each(locales)(
    "F-07 AC-015 shows in %s the about text of the repository, not the launch one",
    async (locale) => {
      const t = texts[locale];
      await setPageText("about", locale, (launch) =>
        launch
          .replace(/^# .*$/m, "# Another about heading")
          .replace(t.facts[0], "another fact of the studio"),
      );
      const { container } = await renderAbout(locale);
      expect(container.querySelector("h1")?.textContent).toBe(
        "Another about heading",
      );
      const text = textOf(container);
      expect(text).toContain("another fact of the studio");
      expect(text).not.toContain(t.aboutTitle);
      expect(text).not.toContain(t.facts[0]);
    },
  );

  it.each(locales)(
    "F-07 AC-015 shows in %s the FAQ questions of the repository, not the launch ones",
    async (locale) => {
      const t = texts[locale];
      const [first] = t.questions;
      await setPageText("faq", locale, (launch) =>
        launch.replace(`## ${first}`, "## Another question?"),
      );
      const { container } = await renderFaq(locale);
      const questions = questionsOf(container).map(
        (section) => section.querySelector("h2")?.textContent,
      );
      expect(questions[0]).toBe("Another question?");
      expect(questions).not.toContain(first);
    },
  );

  it.each(locales)(
    "F-07 AC-015 shows in %s the What to prepare text of the repository as the FAQ's last section",
    async (locale) => {
      await setPageText("prepare", locale, (launch) =>
        launch.replace(/^# .*$/m, "# Another prepare heading"),
      );
      const { container } = await renderFaq(locale);
      const sections = container.querySelectorAll("section");
      const last = sections.item(sections.length - 1);
      expect(last.getAttribute("aria-labelledby")).toBe(PREPARE_ID);
      expect(last.querySelector("h2")?.textContent).toBe(
        "Another prepare heading",
      );
    },
  );

  it.each([
    ["About", AboutPage],
    ["FAQ", FaqPage],
  ] as const)(
    "F-07 AC-015 F-05 AC-022 the %s page answers not found for a language the site does not have",
    async (_, Page) => {
      await expect(
        Page({ params: Promise.resolve({ locale: "fr" }) }),
      ).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    },
  );
});
