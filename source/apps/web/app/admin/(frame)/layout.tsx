import type { ReactNode } from "react";
import { ADMIN_ROOT_PATH } from "../../../admin/sections";
import { requireAdminPage } from "../../../auth/guard";
import { AdminFrame } from "../../../components/admin/frame/admin-frame";
import { NotConfigured } from "../../../components/admin/not-configured";

// The frame of every admin page but the sign-in page, for the admin session
// only (F-08 AC-016); the not-set-up page while sign-in is not set up
// (AC-005). A layout is not told the path and renders in parallel with its
// page, so each page also guards itself with its own "return to" (AC-008).
export default async function FrameLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireAdminPage(ADMIN_ROOT_PATH);
  if (session.status === "not_configured") return <NotConfigured />;
  return <AdminFrame name={session.name}>{children}</AdminFrame>;
}
