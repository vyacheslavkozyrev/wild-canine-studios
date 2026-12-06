import { isPolicyVersionLabel } from "@wcs/core";
import { policyVersion } from "../../../../../site/content";
import {
  contentJson,
  isPolicyId,
  methodNotAllowed,
  notFoundJson,
  policyJson,
} from "../../../public-endpoint";

/** A published or retired version of a policy, such as a signed text (F-07
 * AC-021); an unknown policy, an unknown version or a draft is a 404, and a
 * malformed version is one without a read or a cache entry. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; version: string }> },
): Promise<Response> {
  const { id, version } = await params;
  if (!isPolicyId(id) || !isPolicyVersionLabel(version)) return notFoundJson();
  return contentJson(async () => policyJson(await policyVersion(id, version)));
}

export const POST = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;
export const OPTIONS = methodNotAllowed;
