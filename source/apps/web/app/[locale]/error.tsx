"use client";

import { NotFoundBody } from "../../components/not-found-body";

// The error page inside the frame (F-07 AC-020, D5): a content read failed on
// a page not cached yet. Next.js answers it with status 500 and caches
// nothing, so the next request reads again; `site/content.ts` has logged the
// document type and the code. The texts are in the address's language.
export default function LocaleError() {
  return <NotFoundBody texts="ServerError" />;
}
