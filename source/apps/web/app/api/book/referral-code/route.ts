import { checkReferralCode } from "@wcs/server";
import { contentRepositories } from "../../../../site/content";
import {
  bookJson,
  clientAddress,
  postOnly,
  readBookingBody,
  requestGuard,
} from "../book-endpoint";

export const dynamic = "force-dynamic";

/** The public check of a referral code (F-14 AC-004, AC-035); it counts
 * against the same limit as a request and never logs the code. */
export async function POST(request: Request): Promise<Response> {
  const body = await readBookingBody(request);
  if (!body.ok) return body.response;
  const code =
    typeof body.value === "object" &&
    body.value !== null &&
    "code" in body.value &&
    typeof body.value.code === "string"
      ? body.value.code
      : undefined;
  if (code === undefined) {
    return bookJson({ error: "invalid_input", path: ["code"] }, 400);
  }
  try {
    const result = await checkReferralCode(code, {
      repositories: contentRepositories(),
      guard: requestGuard(),
      address: clientAddress(request),
    });
    if (!result.ok) {
      return result.error.code === "rate_limited"
        ? bookJson({ error: "rate_limited" }, 429, { "Retry-After": "3600" })
        : bookJson({ error: "unavailable" }, 503);
    }
    return bookJson(
      result.valid
        ? { valid: true, discountPercent: result.discountPercent }
        : { valid: false, discountPercent: 0 },
    );
  } catch {
    return bookJson({ error: "unavailable" }, 503);
  }
}

export const GET = postOnly;
export const PUT = postOnly;
export const PATCH = postOnly;
export const DELETE = postOnly;
