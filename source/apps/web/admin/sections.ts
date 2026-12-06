// The sections of the admin area, defined once (F-08 AC-019): the frame's
// navigation, the dashboard's shortcuts and the guard test of AC-008 read this
// list, so adding a section is one entry. The order is the navigation's
// (AC-016); `built` is false for the sections later features build (D2).

export interface AdminSection {
  readonly id: string;
  readonly path: string;
  readonly built: boolean;
}

export const ADMIN_ROOT_PATH = "/admin";

export const adminSections = [
  { id: "dashboard", path: ADMIN_ROOT_PATH, built: true },
  { id: "requests", path: "/admin/requests", built: false },
  { id: "sessions", path: "/admin/sessions", built: false },
  { id: "holidays", path: "/admin/holidays", built: false },
  { id: "portfolio", path: "/admin/portfolio", built: false },
  { id: "services", path: "/admin/services", built: false },
  { id: "referrals", path: "/admin/referrals", built: false },
  { id: "reviews", path: "/admin/reviews", built: false },
  { id: "content", path: "/admin/content", built: true },
] as const satisfies readonly AdminSection[];

export type AdminSectionId = (typeof adminSections)[number]["id"];

/** The section's name in `messages/admin.en.json`, relative to `Admin`. */
export function sectionMessageKey<Id extends AdminSectionId>(
  id: Id,
): `Sections.${Id}` {
  return `Sections.${id}`;
}

/**
 * The section a path belongs to: the dashboard for `/admin` alone, any other
 * section for its path and every path under it; `null` for none.
 */
export function currentSection(pathname: string): AdminSectionId | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  const found = adminSections.find((section) =>
    section.path === ADMIN_ROOT_PATH
      ? path === ADMIN_ROOT_PATH
      : path === section.path || path.startsWith(`${section.path}/`),
  );
  return found?.id ?? null;
}
