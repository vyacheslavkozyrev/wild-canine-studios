import { defineRouting } from "next-intl/routing";

// The address alone decides the language (architecture.md §6 decision 28, F-05 D2, D3):
// English without a prefix, Spanish under `/es`, no locale detection and no cookie.
export const routing = defineRouting({
  locales: ["en", "es"],
  defaultLocale: "en",
  localePrefix: "as-needed",
  localeDetection: false,
  localeCookie: false,
});

export type Locale = (typeof routing.locales)[number];
