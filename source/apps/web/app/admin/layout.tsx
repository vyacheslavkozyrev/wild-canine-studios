import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { ADMIN_LOCALE, adminMessages, adminTranslator } from "../../i18n/admin";
import "../globals.css";

// The root layout of the admin area (F-08 D3): its own document in English,
// outside the language routing, with the site's fonts, tokens and globals and
// the texts of `messages/admin.en.json` (AC-020). Every admin page is rendered
// on its request and never cached, so Next.js answers it with
// `Cache-Control: no-store` (AC-012); search engines are told to keep out.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: adminTranslator()("Metadata.defaultTitle"),
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={ADMIN_LOCALE}>
      <body>
        <NextIntlClientProvider locale={ADMIN_LOCALE} messages={adminMessages}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
