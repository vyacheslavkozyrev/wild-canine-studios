import { createTranslator } from "next-intl";
import adminMessages from "../messages/admin.en.json";

// The admin area is in English only (F-08 D3, architecture.md §6 decision 31):
// every text comes from `messages/admin.en.json`, all of it under the `Admin`
// namespace, never from `en.json` or `es.json`, which `i18n/request.ts` loads
// for the public pages. Server components of the admin area translate with
// `adminTranslator()`, client components with `useTranslations("Admin…")`
// under the admin layout's provider.

export const ADMIN_LOCALE = "en";

export { adminMessages };

/** The translator of the admin texts, keys relative to `Admin`. */
export function adminTranslator() {
  return createTranslator({
    locale: ADMIN_LOCALE,
    messages: adminMessages,
    namespace: "Admin",
  });
}
