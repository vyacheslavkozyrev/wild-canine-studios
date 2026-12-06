import { publishedPolicyVersion } from "../../../../site/content";
import {
  contentJson,
  isPolicyId,
  methodNotAllowed,
  notFoundJson,
  policyJson,
} from "../../public-endpoint";

/**
 * The current published version of a policy (F-07 AC-021); an unknown policy
 * is a 404 without a read, a policy with no published version a 404.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  if (!isPolicyId(id)) return notFoundJson();
  return contentJson(async () => policyJson(await publishedPolicyVersion(id)));
}

export const POST = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;
export const OPTIONS = methodNotAllowed;
