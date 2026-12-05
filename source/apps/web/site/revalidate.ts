import type { Revalidate } from "@wcs/server";
import { revalidateTag } from "next/cache";

/**
 * The revalidator the change functions are given (F-07 AC-019): every page
 * cached with one of the tags renders again on its next request, with the new
 * value (`expire: 0`, so no request is served the old one).
 */
export const revalidateContent: Revalidate = (tags) => {
  for (const tag of tags) {
    revalidateTag(tag, { expire: 0 });
  }
};
