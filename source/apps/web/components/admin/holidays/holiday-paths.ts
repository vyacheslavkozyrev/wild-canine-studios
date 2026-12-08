/** The query of a holiday date's page right after it was added. */
export const ADDED_QUERY = "added";

/** The page of a holiday date just added, which says so (F-12 AC-011). */
export const addedHolidayPath = (id: string) =>
  `/admin/holidays/${encodeURIComponent(id)}?${ADDED_QUERY}=1`;

/** The query of the list right after a date was deleted. */
export const DELETED_QUERY = "deleted";

/** The list page that says the date was deleted (F-12 AC-018). */
export const DELETED_PATH = `/admin/holidays?${DELETED_QUERY}=1`;
