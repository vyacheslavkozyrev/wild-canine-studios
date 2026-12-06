import type { StudioSettingsDocument } from "@wcs/core";
import type { SingletonInput } from "@wcs/server";
import { withAdminRoute } from "../../../../../auth/guard";
import {
  adminContent,
  adminMethodNotAllowed,
  adminResult,
  currentTime,
  readJsonBody,
} from "../../admin-endpoint";

/** The studio settings as stored, read fresh (F-08 AC-025, AC-042). */
export const GET = withAdminRoute<unknown>(async () =>
  adminResult(await adminContent().reader.studioSettings()),
);

/** Saves the studio settings through `saveStudioSettings` (AC-027, AC-042). */
export const PUT = withAdminRoute<unknown>(async (request) => {
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  // Only the shape is known here: `core` checks every field before the write.
  const input = body.value as unknown as SingletonInput<StudioSettingsDocument>;
  return adminResult(
    await adminContent().changes.saveStudioSettings(input, currentTime()),
  );
});

const notAllowed = adminMethodNotAllowed("GET, PUT");
export {
  notAllowed as POST,
  notAllowed as PATCH,
  notAllowed as DELETE,
  notAllowed as OPTIONS,
};
