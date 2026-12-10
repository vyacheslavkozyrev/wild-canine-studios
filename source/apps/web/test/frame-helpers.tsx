import type { Metadata } from "next";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import HomePage, {
  generateMetadata as homeMetadata,
} from "../app/[locale]/page";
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
import LocaleLayout from "../app/[locale]/layout";
import PolicyPage, {
  generateMetadata as policyMetadata,
} from "../app/[locale]/policies/[policy]/page";
import PortfolioPage, {
  generateMetadata as portfolioMetadata,
} from "../app/[locale]/portfolio/page";
import ReviewsPage, {
  generateMetadata as reviewsMetadata,
} from "../app/[locale]/reviews/page";
import ServicesPage, {
  generateMetadata as servicesMetadata,
} from "../app/[locale]/services/page";
import type { SitePage } from "../site/pages";
import { renderInLocale } from "./intl-helpers";

// Test helpers for whole pages: each page of the D1 list as its route renders
// it, and a render of a page inside the real locale layout (header, `main`,
// footer). Tests that use them mock `next-intl/server` with `intlServer`.

type Params = Promise<{ locale: string }>;
type Route = (props: { params: Params }) => Promise<ReactNode>;
type RouteMetadata = (props: { params: Params }) => Promise<Metadata>;

const routes: Record<string, [Route, RouteMetadata]> = {
  home: [HomePage, homeMetadata],
  portfolio: [
    ({ params }) =>
      PortfolioPage({ params, searchParams: Promise.resolve({}) }),
    portfolioMetadata,
  ],
  services: [ServicesPage, servicesMetadata],
  about: [AboutPage, aboutMetadata],
  reviews: [ReviewsPage, reviewsMetadata],
  faq: [FaqPage, faqMetadata],
  contact: [ContactPage, contactMetadata],
  book: [
    ({ params }) => BookPage({ params, searchParams: Promise.resolve({}) }),
    bookMetadata,
  ],
};

/** The route of a D1 page in a language: its content and its metadata. */
export function routeOf(page: SitePage, locale: string) {
  const route = routes[page.id];
  if (route !== undefined) {
    const [Page, metadata] = route;
    return {
      render: () => Page({ params: Promise.resolve({ locale }) }),
      metadata: () => metadata({ params: Promise.resolve({ locale }) }),
    };
  }
  if (!page.id.startsWith("policies/")) {
    throw new Error(`No route for the page ${page.id}`);
  }
  const params = () =>
    Promise.resolve({ locale, policy: page.id.replace("policies/", "") });
  return {
    render: () => PolicyPage({ params: params() }),
    metadata: () => policyMetadata({ params: params() }),
  };
}

/** The address of a D1 page in a language (F-05 D2). */
export function addressOf(page: SitePage, locale: string): string {
  if (locale === "en") return page.path;
  return page.path === "/" ? "/es" : `/es${page.path}`;
}

function childrenOf(element: unknown): ReactNode {
  if (!isValidElement(element)) throw new Error("Not an element");
  return (element as ReactElement<{ children: ReactNode }>).props.children;
}

function childOf(element: unknown): ReactElement {
  const child = childrenOf(element);
  if (!isValidElement(child)) throw new Error("Not a single child");
  return child;
}

/**
 * Renders a document whose root is the locale layout (a page wrapped in
 * `LocaleLayout`, or what `app/global-not-found.tsx` returns), unwrapped down
 * to the provider's children: `<html>` and `<body>` cannot be rendered into a
 * test container. Returns the `lang` of the `html` element, the class of the
 * `body` element and the render.
 */
export async function renderDocument(locale: string, document: unknown) {
  if (!isValidElement(document) || document.type !== LocaleLayout) {
    throw new Error("Not a document of the locale layout");
  }
  const props = document.props as Parameters<typeof LocaleLayout>[0];
  const html: unknown = await LocaleLayout(props);
  if (!isValidElement(html)) throw new Error("Not an element");
  const lang = (html as ReactElement<{ lang?: string }>).props.lang;
  const body = childOf(html);
  if (body.type !== "body") throw new Error("The document has no body");
  const bodyClass = (body as ReactElement<{ className?: string }>).props
    .className;
  const provider = childOf(body);
  return { lang, bodyClass, ...renderInLocale(locale, childrenOf(provider)) };
}

/** Renders a page inside the locale layout, as its route answers it. */
export function renderInFrame(locale: string, page: ReactNode) {
  return renderDocument(
    locale,
    <LocaleLayout params={Promise.resolve({ locale })}>{page}</LocaleLayout>,
  );
}
