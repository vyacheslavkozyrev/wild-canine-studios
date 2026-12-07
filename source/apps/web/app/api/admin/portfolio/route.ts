import { randomUUID } from "node:crypto";
import { withAdminRoute } from "../../../../auth/guard";
import {
  adminJson,
  adminMethodNotAllowed,
  adminResult,
  currentTime,
  photoFields,
  portfolioChanges,
  portfolioUnavailable,
  readFormBody,
} from "../admin-endpoint";

/**
 * Adds a photo through `addPortfolioPhoto` (F-10 AC-032): a multipart body of
 * the `file` and a `fields` part with the texts, filters and flags as JSON. A
 * refused file answers 400 with the path `["file"]`. The photo's id and image
 * version are made here, as `core` has no randomness.
 */
export const POST = withAdminRoute<unknown>(async (request) => {
  const form = await readFormBody(request);
  if (!form.ok) return form.response;
  const file = form.value.get("file");
  const text = form.value.get("fields");
  if (!(file instanceof Blob) || typeof text !== "string") {
    return adminJson({ error: "required", path: ["file"] }, 400);
  }
  let fields: unknown;
  try {
    fields = JSON.parse(text);
  } catch {
    return adminJson({ error: "invalid_json" }, 400);
  }
  if (typeof fields !== "object" || fields === null || Array.isArray(fields)) {
    return adminJson({ error: "invalid_input" }, 400);
  }
  const changes = await portfolioChanges();
  if (changes === null) return portfolioUnavailable();
  const result = await changes.addPortfolioPhoto(
    new Uint8Array(await file.arrayBuffer()),
    photoFields(fields as Record<string, unknown>),
    { id: randomUUID(), imageVersion: randomUUID().slice(0, 8) },
    currentTime(),
  );
  // A refusal without a field is the file's (its type, size or content).
  if (
    !result.ok &&
    "code" in result.error &&
    !("documentType" in result.error)
  ) {
    const { error } = result;
    return adminResult({
      ok: false,
      error: { ...error, path: error.path ?? ["file"] },
    });
  }
  return adminResult(result);
});

const notAllowed = adminMethodNotAllowed("POST");
export {
  notAllowed as GET,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
  notAllowed as OPTIONS,
};
