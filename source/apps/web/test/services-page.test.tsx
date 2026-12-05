import { cleanup, within } from "@testing-library/react";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  type PricingSettings,
  type Service,
} from "@wcs/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import ServicesPage from "../app/[locale]/services/page";
import {
  parseServicesText,
  SERVICE_NOTES,
} from "../components/services/services-text";
import { formatUsd } from "../site/format";
import { setCatalogContent, setLaunchContent } from "./content-helpers";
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
    eyebrow: "Services",
    title: "Services and prices",
    intro: "Every service is on location",
    book: "Book this session",
    bookLabel: (name: string) => `Book this session: ${name}`,
    meta: (minutes: number, photos: number) =>
      `${String(minutes)} minutes · ${String(photos)} edited photo${photos === 1 ? "" : "s"}`,
    notes: {
      extras: "Want more photos?",
      deposit: "The $20 deposit",
      referral: "Referred by a friend?",
      prints: "Prints",
      delivery: "Fast delivery",
    },
    extraPhoto: "Add any extra photo for $10",
    raw: "Raw (unedited) files are not included.",
    prints: "Prints are an optional add-on, quoted on request.",
    contact: "get in touch",
    deposit: [
      "a $20 deposit holds it and counts towards your price",
      "Reschedule once for free with 48 hours' notice",
      "weather moves are always free",
      "If you cancel, the deposit is kept",
      "if we cancel or decline, you get it back in full",
    ],
    referral: "get 10% off the service price",
    delivery: "Your gallery is ready within 7 days of the session.",
    holiday: "Holiday minis are delivered by the date announced",
    policies: "Read the full booking policies",
    bookSession: "Book a session",
    prefix: "",
  },
  es: {
    eyebrow: "Servicios",
    title: "Servicios y precios",
    intro: "Todos los servicios son en el lugar que usted elija",
    book: "Reservar esta sesión",
    bookLabel: (name: string) => `Reservar esta sesión: ${name}`,
    meta: (minutes: number, photos: number) =>
      photos === 1
        ? `${String(minutes)} minutos · 1 foto editada`
        : `${String(minutes)} minutos · ${String(photos)} fotos editadas`,
    notes: {
      extras: "¿Quiere más fotos?",
      deposit: "El depósito de $20",
      referral: "¿Alguien le recomendó?",
      prints: "Impresiones",
      delivery: "Entrega rápida",
    },
    extraPhoto: "Agregue cualquier foto adicional por $10",
    raw: "Los archivos sin editar (RAW) no están incluidos.",
    prints: "Las impresiones son un extra opcional, con cotización a pedido.",
    contact: "escríbanos",
    deposit: [
      "un depósito de $20 la reserva y se descuenta de su precio",
      "Puede cambiar la fecha una vez sin costo con 48 horas de aviso",
      "los cambios por el clima siempre son gratis",
      "Si usted cancela, el depósito no se devuelve",
      "si nosotros cancelamos o rechazamos, se lo devolvemos completo",
    ],
    referral: "obtenga un 10% de descuento en el precio del servicio",
    delivery: "Su galería está lista en un plazo de 7 días",
    holiday: "Las mini sesiones festivas se entregan en la fecha anunciada",
    policies: "Lea las políticas de reserva completas",
    bookSession: "Reservar sesión",
    prefix: "/es",
  },
} as const;

async function renderServicesPage(locale: Locale) {
  const page = await ServicesPage({ params: Promise.resolve({ locale }) });
  return renderInLocale(locale, page);
}

/** The services page with these services and settings in the repositories. */
async function renderServices(
  locale: Locale,
  services: readonly Service[] = LAUNCH_SERVICES,
  pricing: PricingSettings = DEFAULT_PRICING_SETTINGS,
) {
  await setCatalogContent({ services, pricing });
  return renderServicesPage(locale);
}

function cardsOf(container: HTMLElement): HTMLElement[] {
  const list = container.querySelector("ul");
  if (list === null) throw new Error("the page has no list of services");
  return within(list).getAllByRole("listitem");
}

function noteOf(container: HTMLElement, name: string): HTMLElement {
  return within(container).getByRole("region", { name });
}

/** The text of an element, its text nodes joined by a space (so a price
 * never runs into the next number) with runs of white space made single. */
function textOf(element: HTMLElement): string {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    parts.push(node.textContent ?? "");
  }
  return parts.join(" ").replace(/\s+/g, " ");
}

const activeLaunch = LAUNCH_SERVICES.filter((service) => service.active).sort(
  (a, b) => a.sortOrder - b.sortOrder,
);

describe("F-06 services page, the services", () => {
  it.each(locales)(
    "F-06 AC-011 shows in %s every service of the catalog reader in its order with name, description, minutes, photos and price",
    async (locale) => {
      const { container } = await renderServicesPage(locale);
      const cards = cardsOf(container);
      expect(
        cards.map((card) => card.querySelector("h2")?.textContent),
      ).toEqual(activeLaunch.map((service) => service.name[locale]));
      cards.forEach((card, index) => {
        const service = activeLaunch[index];
        if (service === undefined) throw new Error("one card per service");
        const text = textOf(card);
        expect(text).toContain(service.description[locale]);
        expect(text).toContain(formatUsd(service.priceCents));
        expect(text).toContain(
          texts[locale].meta(service.sessionMinutes, service.photoCount),
        );
      });
    },
  );

  it.each(locales)(
    "F-06 AC-011 each card in %s links to the booking page with the service in the address and its name in the link's name after the visible text",
    async (locale) => {
      const { container } = await renderServicesPage(locale);
      cardsOf(container).forEach((card, index) => {
        const service = activeLaunch[index];
        if (service === undefined) throw new Error("one card per service");
        const link = within(card).getByRole("link", {
          name: texts[locale].bookLabel(service.name[locale]),
        });
        expect(link.textContent).toBe(texts[locale].book);
        expect(
          link.getAttribute("aria-label")?.startsWith(texts[locale].book),
        ).toBe(true);
        expect(link.getAttribute("href")).toBe(
          `${texts[locale].prefix}/book?service=${service.id}`,
        );
      });
    },
  );

  it.each(locales)(
    "F-06 AC-011 shows in %s the eyebrow, the heading and the intro from the services file",
    async (locale) => {
      const { container } = await renderServicesPage(locale);
      const heading = within(container).getByRole("heading", { level: 1 });
      expect(heading.textContent).toBe(texts[locale].title);
      expect(within(container).getByText(texts[locale].eyebrow)).toBeTruthy();
      expect(textOf(container)).toContain(texts[locale].intro);
    },
  );

  it.each(locales)(
    "F-07 AC-015 shows in %s the services page text of the repository, not the launch one",
    async (locale) => {
      const repositories = await setLaunchContent();
      const found = await repositories.pageTexts.get("services");
      if (!found.ok || found.value === null) {
        throw new Error("the launch content has a services page text");
      }
      const body = found.value.body[locale].replace(
        /^# .*$/m,
        "# Another title",
      );
      await repositories.pageTexts.put({
        ...found.value,
        body: { ...found.value.body, [locale]: body },
      });
      const { container } = await renderServicesPage(locale);
      const heading = within(container).getByRole("heading", { level: 1 });
      expect(heading.textContent).toBe("Another title");
    },
  );

  it("F-06 AC-011 a service added to the repository appears in its place; an inactive one does not", async () => {
    const [first, second, ...rest] = LAUNCH_SERVICES;
    if (first === undefined || second === undefined) {
      throw new Error("the launch catalog has at least two services");
    }
    const added: Service = {
      ...first,
      id: "pack-walk",
      name: { en: "Pack walk", es: "Paseo en manada" },
      description: { en: "A walk with the pack.", es: "Un paseo en manada." },
      sortOrder: -1,
      priceCents: 12550,
      sessionMinutes: 30,
      photoCount: 1,
    };
    const { container } = await renderServices("en", [
      { ...second, active: false },
      first,
      ...rest,
      added,
    ]);
    const cards = cardsOf(container);
    expect(cards.map((card) => card.querySelector("h2")?.textContent)).toEqual(
      [added, first, ...rest]
        .filter((service) => service.active)
        .map((service) => service.name.en),
    );
    const card = cards[0];
    if (card === undefined) throw new Error("the added service has a card");
    expect(textOf(card)).toContain("$125.50");
    expect(textOf(card)).toContain("30 minutes · 1 edited photo");
    expect(
      within(card)
        .getByRole("link", { name: "Book this session: Pack walk" })
        .getAttribute("href"),
    ).toBe("/book?service=pack-walk");
  });
});

describe("F-06 services page, the explanations", () => {
  it.each(locales)(
    "F-06 AC-013 shows in %s the five boxes in order, each a heading and its text",
    async (locale) => {
      const { container } = await renderServicesPage(locale);
      const titles = SERVICE_NOTES.map((id) => texts[locale].notes[id]);
      titles.forEach((title) => {
        expect(noteOf(container, title)).toBeTruthy();
      });
      const headings = [...container.querySelectorAll("section h2")].map(
        (heading) => heading.textContent,
      );
      expect(headings).toEqual(titles);
    },
  );

  it.each(locales)(
    "F-06 AC-013 explains in %s extra photos, raw files, prints, the deposit and its rules, the referral discount and delivery",
    async (locale) => {
      const { container } = await renderServicesPage(locale);
      const t = texts[locale];
      const extras = textOf(noteOf(container, t.notes.extras));
      expect(extras).toContain(t.extraPhoto);
      expect(extras).toContain(t.raw);
      const deposit = textOf(noteOf(container, t.notes.deposit));
      t.deposit.forEach((rule) => {
        expect(deposit).toContain(rule);
      });
      expect(textOf(noteOf(container, t.notes.referral))).toContain(t.referral);
      expect(textOf(noteOf(container, t.notes.prints))).toContain(t.prints);
      const delivery = textOf(noteOf(container, t.notes.delivery));
      expect(delivery).toContain(t.delivery);
      expect(delivery).toContain(t.holiday);
    },
  );

  it.each(locales)(
    "F-06 AC-013 links in %s the prints box to the contact page, and the page to the booking policies and the booking page",
    async (locale) => {
      const { container } = await renderServicesPage(locale);
      const t = texts[locale];
      expect(
        within(noteOf(container, t.notes.prints))
          .getByRole("link", { name: t.contact })
          .getAttribute("href"),
      ).toBe(`${t.prefix}/contact`);
      expect(
        within(container)
          .getByRole("link", { name: t.policies })
          .getAttribute("href"),
      ).toBe(`${t.prefix}/policies/booking`);
      expect(
        within(container)
          .getByRole("link", { name: t.bookSession })
          .getAttribute("href"),
      ).toBe(`${t.prefix}/book`);
    },
  );
});

describe("F-06 services page, values from the catalog", () => {
  const otherServices: readonly Service[] = activeLaunch.map(
    (service, index) => ({
      ...service,
      priceCents: [12000, 18550, 24000][index] ?? 30000,
      sessionMinutes: [25, 50, 90][index] ?? 95,
      photoCount: [6, 12, 18][index] ?? 21,
    }),
  );
  const otherSettings: PricingSettings = {
    ...DEFAULT_PRICING_SETTINGS,
    depositCents: 3500,
    extraPhotoCents: 1250,
    referralDiscountPercent: 15,
    deliveryDays: 9,
  };

  /** Every amount and period of the launch catalog, as the page would show
   * it: prices, the deposit, the extra photo price, the referral percent and
   * the delivery days. */
  const launchValues = (locale: Locale): RegExp[] => [
    ...activeLaunch.map(
      (service) =>
        new RegExp(`\\${formatUsd(service.priceCents)}(?![\\d.,])`, "u"),
    ),
    new RegExp(
      `\\${formatUsd(DEFAULT_PRICING_SETTINGS.depositCents)}(?![\\d.,])`,
      "u",
    ),
    new RegExp(
      `\\${formatUsd(DEFAULT_PRICING_SETTINGS.extraPhotoCents)}(?![\\d.,])`,
      "u",
    ),
    new RegExp(
      `(?<![\\d.])${String(DEFAULT_PRICING_SETTINGS.referralDiscountPercent)}\\s?%`,
      "u",
    ),
    new RegExp(
      `(?<![\\d.])${String(DEFAULT_PRICING_SETTINGS.deliveryDays)} ${locale === "en" ? "days" : "días"}`,
      "u",
    ),
  ];

  it.each(locales)(
    "F-07 AC-015 F-06 AC-014 with other catalog values the page in %s shows the repository's values and none of the launch values",
    async (locale) => {
      const { container } = await renderServices(
        locale,
        otherServices,
        otherSettings,
      );
      const text = textOf(container);
      for (const value of ["$120", "$185.50", "$240", "$35", "$12.50"]) {
        expect(text).toContain(value);
      }
      expect(text).toContain("15%");
      expect(text).toContain(locale === "en" ? "9 days" : "9 días");
      expect(text).toContain(texts[locale].meta(25, 6));
      expect(
        launchValues(locale).filter((pattern) => pattern.test(text)),
      ).toEqual([]);
    },
  );

  it.each(locales)(
    "F-06 AC-014 the launch catalog in %s shows the launch values (the check finds them)",
    async (locale) => {
      const { container } = await renderServices(locale);
      const text = textOf(container);
      expect(
        launchValues(locale).filter((pattern) => !pattern.test(text)),
      ).toEqual([]);
    },
  );
});

describe("F-06 services file", () => {
  const valid = [
    "# Services",
    "",
    "Intro.",
    ...SERVICE_NOTES.flatMap((id) => [`## ${id}`, "", `Text of ${id}.`, ""]),
  ];

  it("F-06 AC-013 splits a file into its title, intro and five boxes", () => {
    const text = parseServicesText(valid.join("\n"));
    expect(text.title).toBe("Services");
    expect(text.intro).toBe("Intro.");
    expect(text.notes.map((note) => [note.id, note.title, note.text])).toEqual(
      SERVICE_NOTES.map((id) => [id, id, `Text of ${id}.`]),
    );
  });

  it.each([
    [
      "no level-one heading",
      valid.slice(1),
      'the file must start with a "# " heading',
    ],
    ["no intro", [valid[0] ?? "", ...valid.slice(3)], "the intro under the"],
    [
      "a box missing",
      valid.slice(0, -4),
      'the page needs 5 "## " boxes (extras, deposit, referral, prints, delivery), found 4',
    ],
    [
      "a box too many",
      [...valid, "## more", "", "Text."],
      'the page needs 5 "## " boxes (extras, deposit, referral, prints, delivery), found 6',
    ],
    [
      "a box with no text",
      [...valid.slice(0, -4), "## delivery", ""],
      'the "delivery" box has no text',
    ],
    [
      "a second level-one heading",
      [...valid, "# Again"],
      'only the first line may be a "# " heading',
    ],
    [
      "a level-three heading",
      [...valid, "### Detail"],
      'only the first line may be a "# " heading',
    ],
  ])(
    "F-06 AC-013 rejects a file with %s, naming the file",
    (_, lines, message) => {
      expect(() =>
        parseServicesText(lines.join("\n"), "en/services.md"),
      ).toThrow(`en/services.md: ${message}`);
    },
  );
});
