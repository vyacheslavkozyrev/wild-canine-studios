/** The query of a holiday date's page right after it was added. */
export const ADDED_QUERY = "added";

/** The page of a holiday date just added, which says so (F-12 AC-011). */
export const addedHolidayPath = (id: string) =>
  `/admin/holidays/${encodeURIComponent(id)}?${ADDED_QUERY}=1`;
