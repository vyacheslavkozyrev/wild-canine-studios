import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { StubPage } from "../../../components/stub-page";
import { pageMetadata } from "../../../site/metadata";
import { studioSettings } from "../../../site/content";
import { bookPage } from "../../../site/pages";

interface BookProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({
  params,
}: BookProps): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata(bookPage, locale);
}

// The booking page: a stub until F-14 writes the form, with the one line that
// tells a visitor how to book meanwhile (F-05 AC-024, screen 10); the email
// comes from the studio settings in the database (F-06 AC-019, F-07 AC-015).
export default async function BookPage({ params }: BookProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, { email }] = await Promise.all([
    getTranslations({ locale }),
    studioSettings(),
  ]);
  return (
    <StubPage page={bookPage}>
      <p>
        {t.rich("Stub.bookingLine", {
          email,
          link: (chunks) => <a href={`mailto:${email}`}>{chunks}</a>,
        })}
      </p>
    </StubPage>
  );
}
