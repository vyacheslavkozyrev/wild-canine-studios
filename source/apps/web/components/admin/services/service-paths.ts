/** The query of a service's page right after it was added (screen 12). */
export const ADDED_QUERY = "added";

/** The page of a service just added, which says so (AC-013). */
export const addedServicePath = (id: string) =>
  `/admin/services/${encodeURIComponent(id)}?${ADDED_QUERY}=1`;
