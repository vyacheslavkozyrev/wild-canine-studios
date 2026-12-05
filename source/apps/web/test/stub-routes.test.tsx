import { cleanup, screen } from "@testing-library/react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AboutPage, {
  generateMetadata as aboutMetadata,
} from "../app/[locale]/about/page";
import BookPage, {
  generateMetadata as bookMetadata,
} from "../app/[locale]/book/page";
import ContactPage, {
  generateMetadata as contactMetadata,
} from "../app/[locale]/contact/page";
import FaqPage, {
  generateMetadata as faqMetadata,
} from "../app/[locale]/faq/page";
import PolicyPage, {
  generateMetadata as policyMetadata,
  generateStaticParams as policyStaticParams,
} from "../app/[locale]/policies/[policy]/page";
import PortfolioPage, {
  generateMetadata as portfolioMetadata,
} from "../app/[locale]/portfolio/page";
import ReviewsPage, {
  generateMetadata as reviewsMetadata,
} from "../app/[locale]/reviews/page";
import { policyIds, sitePages, type PageId } from "../site/pages";
import { messageAt, renderInLocale } from "./intl-helpers";

vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

afterEach(cleanup);

interface Route {
  render: () => Promise<ReactNode>;
  metadata: () => Promise<Metadata>;
}

type Params = Promise<{ locale: string }>;
type SimpleRoute = (props: { params: Params }) => Promise<ReactNode>;
type SimpleMetadata = (props: { params: Params }) => Promise<Metadata>;

const simpleRoutes: Record<string, [SimpleRoute, SimpleMetadata]> = {
  portfolio: [PortfolioPage, portfolioMetadata],
  about: [AboutPage, aboutMetadata],
  reviews: [ReviewsPage, reviewsMetadata],
  faq: [FaqPage, faqMetadata],
  contact: [ContactPage, contactMetadata],
  book: [BookPage, bookMetadata],
};

function routeFor(id: PageId, locale: string): Route {
  const simple = simpleRoutes[id];
  if (simple !== undefined) {
    const [Page, metadata] = simple;
    return {
      render: () => Page({ params: Promise.resolve({ locale }) }),
      metadata: () => metadata({ params: Promise.resolve({ locale }) }),
    };
  }
  const policy = id.replace("policies/", "");
  const params = () => Promise.resolve({ locale, policy });
  return {
    render: () => PolicyPage({ params: params() }),
    metadata: () => policyMetadata({ params: params() }),
  };
}

const placeholder = {
  en: "Placeholder Coming soon: this page is being written.",
  es: "Pendiente Próximamente: estamos preparando esta página.",
} as const;

const placeholderTag = { en: "Placeholder", es: "Pendiente" } as const;

const bookingLine = {
  en: "Until booking opens, write to info@wildcaninestudios.com",
  es: "Mientras tanto, escríbanos a info@wildcaninestudios.com",
} as const;

/** The pages F-06 has written so far are no longer stubs. */
const written: readonly PageId[] = [
  "home",
  "services",
  "about",
  "faq",
  "contact",
  ...policyIds.map((id) => `policies/${id}` as const),
];

const stubPages = sitePages.filter((page) => !written.includes(page.id));

const cases = (["en", "es"] as const).flatMap((locale) =>
  stubPages.map((page) => [page.id, locale, page.messageKey] as const),
);

describe("F-05 stub routes", () => {
  it("F-05 AC-016 covers every page of the D1 list not yet written", () => {
    expect(stubPages.map((page) => page.id)).toEqual([
      "portfolio",
      "reviews",
      "book",
    ]);
  });

  it.each(cases)(
    "F-05 AC-024 %s in %s renders its name as the heading, its title and the placeholder",
    async (id, locale, messageKey) => {
      const route = routeFor(id, locale);
      const name = String(messageAt(locale, messageKey));
      renderInLocale(locale, await route.render());
      expect(screen.getByRole("heading", { level: 1, name })).toBeTruthy();
      expect(
        screen.getByText(placeholderTag[locale]).closest("p")?.textContent,
      ).toBe(placeholder[locale]);
      expect((await route.metadata()).title).toBe(
        `${name} — Wild Canine Studios`,
      );
    },
  );

  it.each(cases)(
    "F-05 AC-026 %s in %s shows nothing invented",
    async (id, locale, messageKey) => {
      const { container } = renderInLocale(
        locale,
        await routeFor(id, locale).render(),
      );
      const extra = id === "book" ? bookingLine[locale] : "";
      expect(container.textContent).toBe(
        `${String(messageAt(locale, messageKey))}${placeholder[locale]}${extra}`,
      );
      expect(container.querySelectorAll("img, form, svg")).toHaveLength(0);
      expect(container.querySelectorAll("a")).toHaveLength(
        id === "book" ? 1 : 0,
      );
    },
  );

  it.each(["en", "es"] as const)(
    "F-05 AC-024 the booking page in %s adds the line with the studio email as a mailto: link",
    async (locale) => {
      renderInLocale(locale, await routeFor("book", locale).render());
      const link = screen.getByRole("link", {
        name: "info@wildcaninestudios.com",
      });
      expect(link.getAttribute("href")).toBe(
        "mailto:info@wildcaninestudios.com",
      );
      expect(link.closest("p")?.textContent).toBe(bookingLine[locale]);
    },
  );

  it("F-07 AC-019 builds no policy page ahead: each renders on its first request", () => {
    expect(policyStaticParams()).toEqual([]);
  });

  it("F-05 AC-016 answers not found for a policy outside the list", async () => {
    const params = Promise.resolve({ locale: "en", policy: "refunds" });
    await expect(PolicyPage({ params })).rejects.toMatchObject({
      digest: "NEXT_HTTP_ERROR_FALLBACK;404",
    });
  });

  it("F-05 AC-022 answers not found for a policy under a language the site does not have", async () => {
    const params = Promise.resolve({ locale: "api", policy: "release" });
    await expect(PolicyPage({ params })).rejects.toMatchObject({
      digest: "NEXT_HTTP_ERROR_FALLBACK;404",
    });
    await expect(policyMetadata({ params })).rejects.toMatchObject({
      digest: "NEXT_HTTP_ERROR_FALLBACK;404",
    });
  });
});
