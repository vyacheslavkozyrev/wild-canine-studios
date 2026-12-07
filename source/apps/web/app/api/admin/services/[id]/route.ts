import { withAdminRoute } from "../../../../../auth/guard";
import {
  adminContent,
  adminJson,
  adminMethodNotAllowed,
  adminResult,
  currentTime,
  readJsonBody,
  serviceBody,
} from "../../admin-endpoint";

interface ServiceContext {
  readonly params: Promise<{ id: string }>;
}

/**
 * Saves a stored service through `saveService` (F-11 AC-008, AC-023): an id
 * not stored is a 404 and writes nothing; the price is typed in dollars; the
 * sort order stays as stored (the order route changes it).
 */
export const PUT = withAdminRoute<ServiceContext>(async (request, context) => {
  const { id } = await context.params;
  const content = adminContent();
  const stored = await content.adminReader.services();
  if (!stored.ok) return adminResult(stored);
  const service = stored.value.find((candidate) => candidate.id === id);
  if (service === undefined) return adminJson({ error: "not_found" }, 404);
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const input = serviceBody(body.value);
  if (!input.ok) return adminResult(input);
  return adminResult(
    await content.changes.saveService(
      { ...input.value, id, sortOrder: service.sortOrder },
      currentTime(),
    ),
  );
});

const notAllowed = adminMethodNotAllowed("PUT");
export {
  notAllowed as GET,
  notAllowed as POST,
  notAllowed as PATCH,
  notAllowed as DELETE,
  notAllowed as OPTIONS,
};
