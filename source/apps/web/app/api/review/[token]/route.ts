import { submitReview } from "@wcs/server";
import { contentRepositories } from "../../../../site/content";
import {
  clientAddress,
  emailService,
  readBookingBody,
} from "../../book/book-endpoint";
import { REVIEW_HEADERS, reviewGuard, reviewJson } from "../../review-endpoint";

export const dynamic = "force-dynamic";

const text = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

/**
 * Submits a review (F-22 AC-018, AC-020): 200 `received` (also for spam and a review already
 * received); 400 `invalid` with the field code and path; 404 `invalid_link`; 409 `closed`;
 * 429 `too_many` with `Retry-After`; 503 `unavailable`. No answer holds a token, name or text.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> },
): Promise<Response> {
  const { token } = await context.params;
  const body = await readBookingBody(request);
  if (!body.ok) {
    return reviewJson(await body.response.json(), body.response.status);
  }
  if (
    typeof body.value !== "object" ||
    body.value === null ||
    Array.isArray(body.value)
  ) {
    return reviewJson({ error: "invalid" }, 400);
  }
  const input = body.value as Record<string, unknown>;
  const address = clientAddress(request);
  const result = await submitReview(
    token,
    {
      rating: input["rating"],
      text: input["text"],
      shownName: input["shownName"],
      disclosures: input["disclosures"],
      language: input["language"],
      adultConfirmed: input["adultConfirmed"],
      formOpened: text(input["formOpened"]),
      website: text(input["website"]),
    },
    {
      repositories: contentRepositories(),
      email: emailService(),
      guard: reviewGuard(),
      now: new Date(),
      address: address === "unknown" ? undefined : address,
      siteUrl: process.env["SITE_URL"]?.trim() || undefined,
    },
  );
  switch (result.result) {
    case "received":
      return reviewJson({ status: "received" });
    case "invalid":
      return reviewJson(
        {
          error: "invalid",
          code: result.error.code,
          path: result.error.path ?? [],
        },
        400,
      );
    case "invalid_link":
      return reviewJson({ error: "invalid_link" }, 404);
    case "closed":
      return reviewJson({ error: "closed" }, 409);
    case "too_many":
      return reviewJson(
        { error: "too_many", retryAfterSeconds: result.retryAfterSeconds },
        429,
        { "Retry-After": String(result.retryAfterSeconds) },
      );
    default:
      return reviewJson({ error: "unavailable" }, 503);
  }
}

const notAllowed = (): Response =>
  new Response(null, {
    status: 405,
    headers: { ...REVIEW_HEADERS, Allow: "POST" },
  });
export {
  notAllowed as GET,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
};
