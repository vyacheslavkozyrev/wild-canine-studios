import type { Locale } from "../../i18n/routing";

/** What a policy shows while the studio settings have no phone or Instagram
 * handle yet: the placeholder mark, so the page still renders. */
export const PLACEHOLDER = {
  en: {
    phone: "[[placeholder:phone]]",
    instagram: "[[placeholder:Instagram handle]]",
  },
  es: {
    phone: "[[placeholder:teléfono]]",
    instagram: "[[placeholder:usuario de Instagram]]",
  },
} as const satisfies Record<Locale, Record<"phone" | "instagram", string>>;
