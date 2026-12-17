import type { Metadata } from "next";
import {
  galleryView,
  GALLERY_COOKIE_NAME,
  paymentGatewayFromEnv,
} from "@wcs/server";
import { hasLocale } from "next-intl";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { photoStores } from "../../../api/admin/photo-endpoint";
import { ClosedGallery } from "../../../../components/gallery/closed-gallery";
import { GalleryNotice } from "../../../../components/gallery/gallery-notice";
import {
  loadClosedText,
  loadGalleryAdvice,
} from "../../../../components/gallery/gallery-text";
import {
  GALLERY_PAGE_SIZE,
  GalleryView,
} from "../../../../components/gallery/gallery-view";
import { paymentReturnOf } from "../../../../components/gallery/order-state";
import { RestoreConfirming } from "../../../../components/gallery/restore-confirming";
import { PasswordForm } from "../../../../components/gallery/password-form";
import { routing } from "../../../../i18n/routing";
import { contentRepositories } from "../../../../site/content";
import { galleryMetadata, galleryStudioEmail } from "../gallery-page-shared";

interface GalleryProps {
  params: Promise<{ locale: string; token: string }>;
  searchParams: Promise<{
    page?: string | string[];
    payment?: string | string[];
    restoring?: string | string[];
  }>;
}

/** The most "Show more photos" steps a page number may ask for (a gallery of 200 photos). */
const MAX_PAGE = 100;

/** The page number of `?page=`: 1 for a missing or invalid value. */
function pageNumberOf(value: string | string[] | undefined): number {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(n) && n >= 1 ? Math.min(n, MAX_PAGE) : 1;
}

// The address carries the link token and the page reads the gallery's state at every
// request: no caching, no indexing (F-18 AC-011).
export const dynamic = "force-dynamic";

export function generateMetadata({ params }: GalleryProps): Promise<Metadata> {
  return galleryMetadata(params);
}

// The client's gallery page (F-18 screens 08 to 15): the password form while the visitor
// holds no unlock cookie, a notice for an unknown link or a closed gallery, the gallery
// itself once unlocked (`?page=N` lists the first N times 12 photos). The page reads through `galleryView` only. The unlock cookie is set
// on the gallery path of both languages, so the page answers in the language of its
// address and the language switch keeps the visitor unlocked (AC-018).
export default async function GalleryPage({
  params,
  searchParams,
}: GalleryProps) {
  const { locale, token } = await params;
  const query = await searchParams;
  const pageNumber = pageNumberOf(query.page);
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const cookie = (await cookies()).get(GALLERY_COOKIE_NAME)?.value;
  const result = await galleryView(
    token,
    cookie,
    { offset: 0, limit: pageNumber * GALLERY_PAGE_SIZE },
    new Date(),
    {
      repositories: contentRepositories(),
      previews: photoStores().previews,
      gateway: paymentGatewayFromEnv(),
    },
  );
  const email = await galleryStudioEmail();
  const withEmail = email === undefined ? {} : { email };
  switch (result.kind) {
    case "gallery":
      return (
        <GalleryView
          view={result.value}
          token={token}
          advice={await loadGalleryAdvice(locale)}
          pageNumber={pageNumber}
          payment={paymentReturnOf(query.payment)}
        />
      );
    case "locked":
      return <PasswordForm token={token} {...withEmail} />;
    case "closed": {
      const { restoring } = result;
      // Back from Checkout (screen 04): the gallery is still closed, so the payment is
      // being confirmed. The address alone reopens nothing (F-21 AC-023); `?restoring=
      // cancelled` and any other value show the closed page again (AC-018).
      const back = Array.isArray(query.restoring)
        ? query.restoring[0]
        : query.restoring;
      if (back === "done" && restoring.photosStored) {
        return <RestoreConfirming {...withEmail} />;
      }
      const text = restoring.photosStored
        ? await loadClosedText(locale, {
            feeCents: restoring.feeCents,
            days: restoring.reopenDays,
            storedUntilOn: restoring.storedUntilOn,
          })
        : undefined;
      // A database seeded before F-21 has no closed section in the `gallery` text.
      if (restoring.photosStored && text === undefined) {
        return <GalleryNotice kind="unavailable" {...withEmail} />;
      }
      return (
        <ClosedGallery
          token={token}
          closesAt={result.closesAt}
          restoring={restoring}
          {...(text === undefined ? {} : { text })}
          {...withEmail}
        />
      );
    }
    case "unknown_link":
      return <GalleryNotice kind="unknown_link" {...withEmail} />;
    default:
      return <GalleryNotice kind="unavailable" {...withEmail} />;
  }
}
