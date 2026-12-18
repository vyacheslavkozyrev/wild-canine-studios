import { headers } from "next/headers";
import type { ReactNode } from "react";
import { requireAdminPage, safeReturnTo } from "../../../auth/guard";
import { ADMIN_PATH_HEADER } from "../../../auth/paths";
import { AdminFrame } from "../../../components/admin/frame/admin-frame";
import { NotConfigured } from "../../../components/admin/not-configured";
import { storedReviewsWaiting } from "../../../site/content";

// The frame of every admin page but the sign-in page, for the admin session
// only (F-08 AC-016); the not-set-up page while sign-in is not set up
// (AC-005). A layout is not told the path: the proxy hands it the asked-for
// path and query, kept as the "return to" value once checked (AC-004,
// AC-008). The layout renders in parallel with its page, so each page also
// guards itself.
export default async function FrameLayout({
  children,
}: {
  children: ReactNode;
}) {
  const asked = (await headers()).get(ADMIN_PATH_HEADER);
  const session = await requireAdminPage(safeReturnTo(asked));
  if (session.status === "not_configured") return <NotConfigured />;
  return (
    <AdminFrame
      name={session.name}
      reviewsWaiting={await storedReviewsWaiting()}
    >
      {children}
    </AdminFrame>
  );
}
