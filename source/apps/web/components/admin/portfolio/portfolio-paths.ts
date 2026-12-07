/** The query of the list right after a photo was deleted (F-10 AC-029). */
export const DELETED_QUERY = "deleted";

/** The list page that says the photo was deleted. */
export const DELETED_PATH = `/admin/portfolio?${DELETED_QUERY}=1`;

/** The query of a photo's page right after it was added. */
export const ADDED_QUERY = "added";

/** The page of a photo just added, which says so (AC-022). */
export const addedPhotoPath = (id: string) =>
  `/admin/portfolio/${encodeURIComponent(id)}?${ADDED_QUERY}=1`;
