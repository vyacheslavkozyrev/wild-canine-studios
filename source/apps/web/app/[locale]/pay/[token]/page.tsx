import type { Metadata } from "next";
import {
  paymentGatewayFromEnv,
  readPayPage,
  startDepositPayment,
} from "@wcs/server";
import { hasLocale } from "next-intl";
import { notFound, redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { PayNotice } from "../../../../components/pay/pay-notice";
import { routing } from "../../../../i18n/routing";
import { contentRepositories } from "../../../../site/content";
import { payMetadata, payStudioEmail } from "../pay-page-shared";

interface PayProps {
  params: Promise<{ locale: string; token: string }>;
}

// The address carries the pay token and the page reads the booking's state at
// every request: no caching, no indexing (F-16 AC-012, AC-013, AC-039).
export const dynamic = "force-dynamic";

export function generateMetadata({ params }: PayProps): Promise<Metadata> {
  return payMetadata(params);
}

// The pay page: an open page makes a fresh Checkout Session and sends the
// browser to it (AC-012); every other state is a page in words. The token, the
// session and the address of Stripe are never logged.
// A GET changes no booking state: an email link scanner that opens the link
// only makes an unpaid Checkout Session, which expires by itself and charges
// nothing; a payment changes state only on the verified webhook.
export default async function PayPage({ params }: PayProps) {
  const { locale, token } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const email = await payStudioEmail();
  const context = { repositories: contentRepositories(), now: new Date() };
  const page = await readPayPage(token, context);
  if (!page.ok)
    return (
      <PayNotice kind="unavailable" {...(email !== undefined && { email })} />
    );
  const { state, firstName, serviceName } = page.value;
  if (state !== "open") {
    return (
      <PayNotice
        kind={state}
        {...(email !== undefined && { email })}
        {...(firstName !== undefined && { firstName })}
        {...(serviceName !== undefined && { serviceName })}
      />
    );
  }
  const started = await startDepositPayment(token, {
    ...context,
    gateway: paymentGatewayFromEnv(),
  });
  // `redirect` throws to leave the page, so it stays outside any try block.
  if (started.ok) redirect(started.value.redirectUrl);
  if (started.error.code === "not_configured") {
    return (
      <PayNotice
        kind="not_configured"
        {...(email !== undefined && { email })}
      />
    );
  }
  if (started.error.code === "not_open") {
    const { view } = started.error;
    return (
      <PayNotice
        kind={view.state === "open" ? "unavailable" : view.state}
        {...(email !== undefined && { email })}
        {...(view.firstName !== undefined && { firstName: view.firstName })}
        {...(view.serviceName !== undefined && {
          serviceName: view.serviceName,
        })}
      />
    );
  }
  return (
    <PayNotice kind="unavailable" {...(email !== undefined && { email })} />
  );
}
