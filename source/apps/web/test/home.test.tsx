import { cleanup, screen, within } from "@testing-library/react";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  SERVICE_AREA,
} from "@wcs/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import HomePage from "../app/[locale]/page";
import { Home } from "../components/home/home";
import {
  HOME_STEPS,
  loadHomeText,
  parseHomeText,
  type HomeText,
} from "../components/home/home-text";
import {
  launchPhotos,
  setCatalogContent,
  setLaunchContent,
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

const texts = {
  en: {
    headline: "Calm sessions. Fast photos. Portraits of the dogs you love.",
    intro: "at an easy pace that lets nervous and excited pups relax",
    book: "Book a session",
    seeWork: "See the work",
    work: "Some favourites",
    services: "Simple prices, no surprises",
    how: "From hello to download in four steps",
    where: "We come to you",
    steps: [
      "Book a session",
      "We confirm, you pay $20",
      "Choose your favourites",
      "Download",
    ],
    prefix: "",
  },
  es: {
    headline:
      "Sesiones tranquilas. Fotos rápidas. Retratos de los perros que usted quiere.",
    intro: "a un ritmo tranquilo que ayuda a relajarse",
    book: "Reservar sesión",
    seeWork: "Ver el trabajo",
    work: "Algunas favoritas",
    services: "Precios claros, sin sorpresas",
    how: "Del primer saludo a la descarga, en cuatro pasos",
    where: "Vamos a donde usted esté",
    steps: [
      "Reserve una sesión",
      "Confirmamos y usted paga $20",
      "Elija sus favoritas",
      "Descargue",
    ],
    prefix: "/es",
  },
} as const;

async function renderHomePage(locale: string) {
  const page = await HomePage({ params: Promise.resolve({ locale }) });
  return renderInLocale(locale, page);
}

/** The level-one heading and the level-two headings, in document order. */
function headingsInOrder(container: HTMLElement): string[] {
  return [...container.querySelectorAll("h1, h2")].map(
    (heading) => heading.textContent ?? "",
  );
}

function stepsOf(container: HTMLElement): HTMLElement[] {
  const how = within(container).getByRole("region", {
    name: /four steps|cuatro pasos/,
  });
  return within(how).getAllByRole("listitem");
}

describe("F-06 home page, top and bottom", () => {
  it.each(locales)(
    "F-06 AC-006 shows in %s the heading and intro of its home file, then Our work, Services, How it works and Where we shoot",
    async (locale) => {
      const { container } = await renderHomePage(locale);
      const text = texts[locale];
      expect(headingsInOrder(container)).toEqual([
        text.headline,
        text.work,
        text.services,
        text.how,
        text.where,
      ]);
      const intro = within(container).getByRole("region", {
        name: text.headline,
      });
      expect(intro.textContent).toContain(text.intro);
    },
  );

  it.each(locales)(
    "F-06 AC-006 links Book a session and See the work to pages of the current language (%s)",
    async (locale) => {
      const { container } = await renderHomePage(locale);
      const text = texts[locale];
      const intro = within(container).getByRole("region", {
        name: text.headline,
      });
      expect(
        within(intro)
          .getByRole("link", { name: text.book })
          .getAttribute("href"),
      ).toBe(`${text.prefix}/book`);
      expect(
        within(intro)
          .getByRole("link", { name: text.seeWork })
          .getAttribute("href"),
      ).toBe(`${text.prefix}/portfolio`);
    },
  );

  it("F-06 AC-009 renders nothing in the holiday offer's place while there is no offer", async () => {
    const { container } = await renderHomePage("en");
    // The page's JSON-LD script (AC-037) follows the sections.
    const sections = [...container.children].filter(
      (element) => element.tagName !== "SCRIPT",
    );
    expect(sections.map((section) => section.tagName)).toEqual([
      "SECTION",
      "SECTION",
      "SECTION",
      "SECTION",
      "SECTION",
    ]);
    expect(sections[1]?.getAttribute("aria-labelledby")).toBe("home-work");
    expect(sections[0]?.getAttribute("aria-labelledby")).toBe("home-title");
    expect(container.querySelectorAll("aside")).toHaveLength(0);
  });

  it("F-06 AC-009 renders a given offer between the intro and Our work", async () => {
    const text = await loadHomeText("en");
    const { container } = renderInLocale(
      "en",
      <Home
        text={text}
        photos={launchPhotos}
        services={LAUNCH_SERVICES}
        areaStatement={SERVICE_AREA.statement}
        offer={<aside data-testid="offer">Offer</aside>}
      />,
    );
    const offer = screen.getByTestId("offer");
    expect(offer.previousElementSibling?.getAttribute("aria-labelledby")).toBe(
      "home-title",
    );
    expect(offer.nextElementSibling?.getAttribute("aria-labelledby")).toBe(
      "home-work",
    );
    expect(container.children).toHaveLength(6);
  });

  it.each(locales)(
    "F-06 AC-010 shows in %s the four steps of the home file with the launch amounts and periods",
    async (locale) => {
      const { container } = await renderHomePage(locale);
      const steps = stepsOf(container);
      expect(steps).toHaveLength(HOME_STEPS);
      expect(
        steps.map((step) => step.querySelector("h3")?.textContent),
      ).toEqual(texts[locale].steps);
      const how = steps.map((step) => step.textContent).join(" ");
      expect(how).toContain("$20");
      expect(how).toMatch(/7 (days|días)/);
      expect(how).toMatch(/60 (days|días)/);
    },
  );

  it.each(locales)(
    "F-07 AC-015 F-06 AC-010 fills the deposit and the periods in %s from the pricing settings, not from the page",
    async (locale) => {
      await setCatalogContent({
        pricing: {
          ...DEFAULT_PRICING_SETTINGS,
          depositCents: 2500,
          deliveryDays: 10,
          galleryWindowDays: 45,
        },
      });
      const { container } = await renderHomePage(locale);
      const page = container.textContent ?? "";
      expect(page).toContain("$25");
      expect(page).toMatch(/10 (days|días)/);
      expect(page).toMatch(/45 (days|días)/);
      expect(page).not.toMatch(/\$20(?!\d)/);
      expect(page).not.toMatch(/\b7 (days|días)/);
      expect(page).not.toMatch(/60 (days|días)/);
    },
  );

  it.each(locales)(
    "F-07 AC-015 shows in %s the home page text of the repository, not the launch one",
    async (locale) => {
      const repositories = await setLaunchContent();
      const found = await repositories.pageTexts.get("home");
      if (!found.ok || found.value === null) {
        throw new Error("the launch content has a home page text");
      }
      const body = found.value.body[locale].replace(
        /^# .*$/m,
        "# Another headline",
      );
      await repositories.pageTexts.put({
        ...found.value,
        body: { ...found.value.body, [locale]: body },
      });
      const { container } = await renderHomePage(locale);
      expect(container.querySelector("h1")?.textContent).toBe(
        "Another headline",
      );
    },
  );

  it.each(locales)(
    "F-06 AC-010 Where we shoot shows the service area statement of core in %s and links to the booking page",
    async (locale) => {
      const { container } = await renderHomePage(locale);
      const text = texts[locale];
      const band = within(container).getByRole("region", { name: text.where });
      expect(
        within(band).getByText(SERVICE_AREA.statement[locale]),
      ).toBeTruthy();
      expect(
        within(band)
          .getByRole("link", { name: text.book })
          .getAttribute("href"),
      ).toBe(`${text.prefix}/book`);
    },
  );
});

describe("F-06 home file", () => {
  it("F-06 AC-006 the English and Spanish home files differ and both have four steps", async () => {
    const [en, es]: HomeText[] = await Promise.all(
      locales.map((locale) => loadHomeText(locale)),
    );
    expect(en?.steps).toHaveLength(HOME_STEPS);
    expect(es?.steps).toHaveLength(HOME_STEPS);
    expect(en?.headline).not.toBe(es?.headline);
    expect(en?.intro).not.toBe(es?.intro);
  });

  const steps = [1, 2, 3, 4]
    .map((n) => `### Step ${String(n)}\n\nText ${String(n)}.`)
    .join("\n\n");

  it("F-06 AC-006 splits a home file into heading, intro and steps", () => {
    expect(
      parseHomeText(`\n# Hello there\n\nAn *intro*.\n\n${steps}\n`),
    ).toEqual({
      headline: "Hello there",
      intro: "An *intro*.",
      steps: [1, 2, 3, 4].map((n) => ({
        title: `Step ${String(n)}`,
        text: `Text ${String(n)}.`,
      })),
    });
  });

  it.each([
    [
      "no level-one heading",
      `An intro.\n\n${steps}`,
      /must start with a "# " heading/,
    ],
    [
      "a level-two heading first",
      `## Hello\n\nAn intro.\n\n${steps}`,
      /must start/,
    ],
    ["an empty intro", `# Hello\n\n${steps}`, /intro .* is empty/],
    [
      "three steps",
      "# Hello\n\nIntro.\n\n### One\n\nA.\n\n### Two\n\nB.\n\n### Three\n\nC.",
      /needs 4 "### " steps, found 3/,
    ],
    [
      "five steps",
      `# Hello\n\nIntro.\n\n${steps}\n\n### Five\n\nE.`,
      /needs 4 "### " steps, found 5/,
    ],
    [
      "a second level-one heading",
      `# Hello\n\nIntro.\n\n# Again\n\n${steps}`,
      /only the first line may be a "# " heading/,
    ],
    [
      "a level-two heading",
      `# Hello\n\nIntro.\n\n${steps}\n\n## More`,
      /no "## " heading/,
    ],
    [
      "a step with no text",
      "# Hello\n\nIntro.\n\n### One\n\nA.\n\n### Two\n\n### Three\n\nC.\n\n### Four\n\nD.",
      /step 2 has no text/,
    ],
  ])(
    "F-06 AC-006 refuses a home file with %s, naming the file",
    (_, body, message) => {
      expect(() => parseHomeText(body, "es/home.md")).toThrow(message);
      expect(() => parseHomeText(body, "es/home.md")).toThrow("es/home.md");
    },
  );
});
