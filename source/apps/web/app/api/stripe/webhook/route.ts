import { randomUUID } from "node:crypto";
import {
  createDeliveryZipQueue,
  handleStripeEvent,
  paymentGatewayFromEnv,
} from "@wcs/server";
import { contentRepositories } from "../../../../site/content";
import { revalidateContent } from "../../../../site/revalidate";
import { emailService } from "../../book/book-endpoint";

// Stripe's deliveries (F-16 AC-019, AC-025, AC-038): not under the admin
// session and not under the locale middleware (the proxy skips `/api`). The
// signature covers the raw bytes, so the body is read as text and never
// parsed here. Nothing is logged and no answer carries a detail.

/** A Stripe event is a few kilobytes; a larger body is refused unread. */
export const MAX_BODY_BYTES = 1024 * 1024;

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

const answer = (status: number): Response =>
  new Response(null, { status, headers: NO_STORE });

export async function POST(request: Request): Promise<Response> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return answer(413);
  }
  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return answer(400);
  }
  if (new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) {
    return answer(413);
  }
  const result = await handleStripeEvent(
    rawBody,
    request.headers.get("stripe-signature"),
    {
      repositories: contentRepositories(),
      gateway: paymentGatewayFromEnv(),
      email: emailService(),
      siteUrl: process.env["SITE_URL"]?.trim() || undefined,
      zipQueue: createDeliveryZipQueue(process.env),
      now: new Date(),
      newId: randomUUID,
      revalidate: revalidateContent,
    },
  );
  switch (result.status) {
    case "processed":
    case "duplicate":
    case "ignored":
      return answer(200);
    case "invalid_signature":
      return answer(400);
    default:
      return answer(503);
  }
}

const notAllowed = (): Response =>
  new Response(null, {
    status: 405,
    headers: { ...NO_STORE, Allow: "POST" },
  });

export {
  notAllowed as GET,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
  notAllowed as OPTIONS,
};
