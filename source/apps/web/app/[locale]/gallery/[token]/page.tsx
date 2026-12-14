import type { Metadata } from "next";
import { galleryView, GALLERY_COOKIE_NAME } from "@wcs/server";
import { hasLocale } from "next-intl";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { photoStores } from "../../../api/admin/photo-endpoint";
import { GalleryNotice } from "../../../../components/gallery/gallery-notice";
import { GalleryView } from "../../../../components/gallery/gallery-view";
import { PasswordForm } from "../../../../components/gallery/password-form";
import { routing } from "../../../../i18n/routing";
import { contentRepositories } from "../../../../site/content";
import { galleryMetadata, galleryStudioEmail } from "../gallery-page-shared";

interface GalleryProps {
  params: Promise<{ locale: string; token: string }>;
}

/** The photos the first page of the unlocked gallery lists (screens 13 and 14). */
const FIRST_PAGE = 12;

// The address carries the link token and the page reads the gallery's state at every
// request: no caching, no indexing (F-18 AC-011).
export const dynamic = "force-dynamic";

export function generateMetadata({ params }: GalleryProps): Promise<Metadata> {
  return galleryMetadata(params);
}

// The client's gallery page (F-18 screens 08 to 15): the password form while the visitor
// holds no unlock cookie, a notice for an unknown link or a closed gallery, the gallery
// itself once unlocked. The page reads through `galleryView` only. The unlock cookie is set
// on the gallery path of both languages, so the page answers in the language of its
// address and the language switch keeps the visitor unlocked (AC-018).
export default async function GalleryPage({ params }: GalleryProps) {
  const { locale, token } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const cookie = (await cookies()).get(GALLERY_COOKIE_NAME)?.value;
  const result = await galleryView(
    token,
    cookie,
    { offset: 0, limit: FIRST_PAGE },
    new Date(),
    { repositories: contentRepositories(), previews: photoStores().previews },
  );
  const email = await galleryStudioEmail();
  const withEmail = email === undefined ? {} : { email };
  switch (result.kind) {
    case "gallery":
      return <GalleryView view={result.value} />;
    case "locked":
      return <PasswordForm token={token} {...withEmail} />;
    case "closed":
      return (
        <GalleryNotice
          kind="closed"
          closesAt={result.closesAt}
          {...withEmail}
        />
      );
    case "unknown_link":
      return <GalleryNotice kind="unknown_link" {...withEmail} />;
    default:
      return <GalleryNotice kind="unavailable" {...withEmail} />;
  }
}
