/** The query of a referrer's page right after the referrer was added. */
export const ADDED_QUERY = "added";

/** The page of a referrer just added, which says so (F-13 AC-012). */
export const addedReferrerPath = (id: string) =>
  `/admin/referrals/${encodeURIComponent(id)}?${ADDED_QUERY}=1`;
