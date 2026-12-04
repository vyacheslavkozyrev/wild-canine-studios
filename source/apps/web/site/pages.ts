// The pages of the public site (F-05 D1): the single list the navigation, the
// footer's policy links, the language switch and the stub routes are built from.
// A path is the English address; the Spanish one has `/es` in front (D2).

export const navigationIds = [
  "portfolio",
  "services",
  "about",
  "reviews",
  "faq",
  "contact",
] as const;

export const policyIds = [
  "booking",
  "rules",
  "liability",
  "release",
  "gallery",
  "reviews",
  "terms",
  "privacy",
] as const;

export type NavigationId = (typeof navigationIds)[number];
export type PolicyId = (typeof policyIds)[number];
export type PageId = "home" | NavigationId | "book" | `policies/${PolicyId}`;

export interface SitePage {
  readonly id: PageId;
  readonly path: string;
  /** Key of the page name in the message files. */
  readonly messageKey: string;
  /** Whether the page is a link of the main navigation. */
  readonly navigation: boolean;
}

export const homePage: SitePage = {
  id: "home",
  path: "/",
  messageKey: "Pages.home",
  navigation: false,
};

export const navigationPages: readonly SitePage[] = navigationIds.map((id) => ({
  id,
  path: `/${id}`,
  messageKey: `Pages.${id}`,
  navigation: true,
}));

export const bookPage: SitePage = {
  id: "book",
  path: "/book",
  messageKey: "Pages.book",
  navigation: false,
};

export const policyPages: readonly SitePage[] = policyIds.map((id) => ({
  id: `policies/${id}`,
  path: `/policies/${id}`,
  messageKey: `Pages.policies.${id}`,
  navigation: false,
}));

export const sitePages: readonly SitePage[] = [
  homePage,
  ...navigationPages,
  bookPage,
  ...policyPages,
];

export function pageById(id: PageId): SitePage {
  const page = sitePages.find((candidate) => candidate.id === id);
  if (page === undefined) {
    throw new Error(`Unknown page: ${id}`);
  }
  return page;
}
