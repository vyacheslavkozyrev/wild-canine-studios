import { signedCopyBlobName } from "@wcs/core";
import { createAgreementStore } from "@wcs/server";
import { withAdminRoute } from "../../../../../auth/guard";
import { adminJson, adminMethodNotAllowed } from "../../admin-endpoint";

interface CopyContext {
  readonly params: Promise<{ releaseId: string }>;
}

/**
 * The signed copy of a release for the signed-in admin only (F-15 AC-032): the
 * name is the release id with `.pdf`, as the copy link gives it. The local
 * folder's PDF is served from here; a Blob store answers a redirect to a
 * short-lived link. The container is never public.
 */
export const GET = withAdminRoute<CopyContext>(async (_request, context) => {
  const { releaseId } = await context.params;
  const name = releaseId.replace(/\.pdf$/, "");
  try {
    const store = createAgreementStore(process.env);
    const blobName = signedCopyBlobName(name);
    const link = await store.downloadUrl(blobName, new Date());
    if (!link.ok) {
      return adminJson(
        { error: link.error },
        link.error === "not_found" ? 404 : 503,
      );
    }
    if (!link.value.startsWith("/")) {
      return new Response(null, {
        status: 302,
        headers: { Location: link.value, "Cache-Control": "no-store" },
      });
    }
    const file = await store.get(blobName);
    if (!file.ok) {
      return adminJson(
        { error: file.error },
        file.error === "not_found" ? 404 : 503,
      );
    }
    return new Response(new Uint8Array(file.value), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="signed-photo-release.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return adminJson({ error: "unavailable" }, 503);
  }
});

const notAllowed = adminMethodNotAllowed("GET");
export {
  notAllowed as POST,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
  notAllowed as OPTIONS,
};
