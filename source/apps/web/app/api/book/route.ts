import { requestSession } from "@wcs/server";
import {
  bookJson,
  clientAddress,
  postOnly,
  readBookingBody,
  sessionContext,
  sessionResponse,
} from "./book-endpoint";
import { revalidateContent } from "../../../site/revalidate";

export const dynamic = "force-dynamic";

/** A booking request (F-14 AC-021, AC-034, AC-035, AC-036). */
export async function POST(request: Request): Promise<Response> {
  const body = await readBookingBody(request);
  if (!body.ok) return body.response;
  try {
    const result = await requestSession(body.value, {
      ...sessionContext(clientAddress(request)),
      revalidate: revalidateContent,
    });
    return sessionResponse(result);
  } catch {
    return bookJson({ error: "unavailable" }, 503);
  }
}

export const GET = postOnly;
export const PUT = postOnly;
export const PATCH = postOnly;
export const DELETE = postOnly;
