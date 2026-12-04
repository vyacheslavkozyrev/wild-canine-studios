import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { NotFoundBody } from "../components/not-found-body";
import LocaleLayout from "./[locale]/layout";

// The not-found page inside the frame (F-05 AC-022, screen 09). Next.js serves
// this file, server-rendered with status 404, for every address that matches
// no route: the locale layout's `dynamicParams = false` and the policy page's
// keep unknown addresses out of the route tree, where a `notFound()` would
// answer with an empty, script-rendered document. The language comes from the
// request: Spanish under `/es` (the proxy tells next-intl), English everywhere
// else, including addresses the proxy skips (`/missing.png`). Only this route
// reads the request, so the pages stay prerendered.

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = await getTranslations({ locale });
  return { title: t("Metadata.title", { page: t("NotFound.title") }) };
}

export default async function GlobalNotFound() {
  const locale = await getLocale();
  return (
    <LocaleLayout params={Promise.resolve({ locale })}>
      <NotFoundBody />
    </LocaleLayout>
  );
}
