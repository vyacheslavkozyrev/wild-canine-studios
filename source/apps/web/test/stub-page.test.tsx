import { cleanup, screen } from "@testing-library/react";
import { isValidElement, type ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import LocaleLayout, { generateStaticParams } from "../app/[locale]/layout";
import HomePage from "../app/[locale]/page";
import { StubPage } from "../components/stub-page";
import { homePage, pageById } from "../site/pages";
import { renderInLocale } from "./intl-helpers";

vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

afterEach(cleanup);

describe("F-05 stub page", () => {
  it.each([
    [
      "en",
      "services",
      "Services",
      "Placeholder",
      "Coming soon: this page is being written.",
    ],
    [
      "es",
      "services",
      "Servicios",
      "Pendiente",
      "Próximamente: estamos preparando esta página.",
    ],
    [
      "en",
      "policies/privacy",
      "Privacy policy",
      "Placeholder",
      "Coming soon: this page is being written.",
    ],
    [
      "es",
      "faq",
      "Preguntas frecuentes",
      "Pendiente",
      "Próximamente: estamos preparando esta página.",
    ],
  ] as const)(
    "F-05 AC-024 in %s renders %s with its name as the heading and the labelled placeholder",
    (locale, id, heading, tag, comingSoon) => {
      renderInLocale(locale, <StubPage page={pageById(id)} />);
      expect(
        screen.getByRole("heading", { level: 1, name: heading }),
      ).toBeTruthy();
      const placeholder = screen.getByText(tag).closest("p");
      expect(placeholder?.textContent).toBe(`${tag} ${comingSoon}`);
    },
  );

  it("F-05 AC-026 shows nothing but the heading and the placeholder", () => {
    const { container } = renderInLocale("en", <StubPage page={homePage} />);
    expect(container.textContent).toBe(
      "Wild Canine StudiosPlaceholder Coming soon: this page is being written.",
    );
    expect(container.querySelectorAll("img, a, form, svg")).toHaveLength(0);
  });

  it.each([
    ["en", "Placeholder", "Coming soon: this page is being written."],
    ["es", "Pendiente", "Próximamente: estamos preparando esta página."],
  ])(
    "F-05 AC-024 the home page in %s is the stub with the studio name",
    async (locale, tag, comingSoon) => {
      const page = await HomePage({ params: Promise.resolve({ locale }) });
      renderInLocale(locale, page);
      expect(
        screen.getByRole("heading", { level: 1, name: "Wild Canine Studios" }),
      ).toBeTruthy();
      expect(screen.getByText(tag).closest("p")?.textContent).toBe(
        `${tag} ${comingSoon}`,
      );
    },
  );
});

describe("F-05 locale layout", () => {
  it("F-05 AC-016 builds every page in English and Spanish", () => {
    expect(generateStaticParams()).toEqual([
      { locale: "en" },
      { locale: "es" },
    ]);
  });

  it.each(["en", "es"])(
    "F-05 AC-016 sets lang=%s on the html element",
    async (locale) => {
      const html: unknown = await LocaleLayout({
        children: null,
        params: Promise.resolve({ locale }),
      });
      expect(isValidElement(html)).toBe(true);
      const element = html as ReactElement<{ lang: string }>;
      expect(element.type).toBe("html");
      expect(element.props.lang).toBe(locale);
    },
  );

  it("F-05 AC-016 answers not found for a language the site does not have", async () => {
    await expect(
      LocaleLayout({
        children: null,
        params: Promise.resolve({ locale: "fr" }),
      }),
    ).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
  });
});
