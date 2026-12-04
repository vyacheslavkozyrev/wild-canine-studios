import { render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createTranslator,
  NextIntlClientProvider,
  type AbstractIntlMessages,
} from "next-intl";
import type { ReactNode } from "react";

// Test helpers for pages and components that read their texts through
// next-intl: the real message files, a stand-in for `next-intl/server` (whose
// functions only run in React Server Components) and a render with a provider.

export function messagesFor(locale: string): AbstractIntlMessages {
  const file = join(
    dirname(fileURLToPath(import.meta.url)),
    "..",
    "messages",
    `${locale}.json`,
  );
  return JSON.parse(readFileSync(file, "utf8")) as AbstractIntlMessages;
}

/** The raw message at a dotted key (`Pages.policies.privacy`), if any. */
export function messageAt(locale: string, key: string): unknown {
  let value: unknown = messagesFor(locale);
  for (const part of key.split(".")) {
    if (typeof value !== "object" || value === null) {
      return undefined;
    }
    value = (value as Record<string, unknown>)[part];
  }
  return value;
}

/** Replacement module for `vi.mock("next-intl/server", …)`. */
export const intlServer = {
  setRequestLocale: () => undefined,
  getTranslations: ({ locale }: { locale: string }) =>
    Promise.resolve(
      createTranslator({ locale, messages: messagesFor(locale) }),
    ),
};

export function renderInLocale(locale: string, ui: ReactNode) {
  return render(
    <NextIntlClientProvider locale={locale} messages={messagesFor(locale)}>
      {ui}
    </NextIntlClientProvider>,
  );
}
