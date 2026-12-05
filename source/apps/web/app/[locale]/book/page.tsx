import type { Metadata } from "next";
import { STUDIO } from "@wcs/core";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { StubPage } from "../../../components/stub-page";
import { pageMetadata } from "../../../site/metadata";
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
// comes from the studio settings (F-06 AC-019).
export default async function BookPage({ params }: BookProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale });
  const email = STUDIO.email;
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
