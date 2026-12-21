import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BookingForm } from "../../../components/book/booking-form";
import { BookingUnavailable } from "../../../components/book/booking-unavailable";
import styles from "../../../components/book/book-page.module.css";
import { routing } from "../../../i18n/routing";
import { bookingForm, studioSettings } from "../../../site/content";
import { pageMetadata } from "../../../site/metadata";
import { bookPage } from "../../../site/pages";

// Rendered on every request: the page reads `?service=`, which a page built ahead
// of time (the locale segment has `generateStaticParams`) cannot do: the
// production build answered 500 (DYNAMIC_SERVER_USAGE) while `next dev` did not.
export const dynamic = "force-dynamic";

interface BookProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ service?: string | string[] }>;
}

export async function generateMetadata({
  params,
}: Pick<BookProps, "params">): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata(bookPage, locale);
}

/** The studio email for the error's line, or nothing when it cannot be read. */
async function studioEmail(): Promise<string | undefined> {
  try {
    return (await studioSettings()).email;
  } catch {
    return undefined;
  }
}

// The booking page (F-14 US-001, screens 01, 02, 11): the form with the active
// services read from the database, `?service=<id>` choosing one of them (an
// id that is not offered is ignored), or an error with a retry when the
// database cannot be read: never an empty form (AC-004).
export default async function BookPage({ params, searchParams }: BookProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);
  const [{ service }, t, form] = await Promise.all([
    searchParams,
    getTranslations({ locale }),
    bookingForm(),
  ]);
  const email = await studioEmail();
  const requested = typeof service === "string" ? service : undefined;
  const chosen =
    form.ok && form.value.services.some((s) => s.id === requested)
      ? requested
      : undefined;
  return (
    <section className={styles.page}>
      <p className={styles.eyebrow}>{t("Booking.eyebrow")}</p>
      <h1 className={styles.title}>{t("Booking.title")}</h1>
      {form.ok ? null : <p className={styles.intro}>{t("Booking.intro")}</p>}
      {form.ok ? (
        <BookingForm
          intro={<p className={styles.intro}>{t("Booking.intro")}</p>}
          data={form.value}
          initialServiceId={chosen}
          email={email}
        />
      ) : (
        <BookingUnavailable email={email} serviceId={requested} />
      )}
    </section>
  );
}
