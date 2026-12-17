import {
  openGallery,
  paymentGatewayFromEnv,
  type UnlockCookie,
} from "@wcs/server";
import { contentRepositories } from "../../../../../site/content";
import { clientAddress, readBookingBody } from "../../../book/book-endpoint";
import {
  galleryGuard,
  galleryJson,
  GALLERY_HEADERS,
} from "../../../gallery-endpoint";

export const dynamic = "force-dynamic";

/** The longest password the form accepts; a longer one is refused before any compare. */
const MAX_PASSWORD_LENGTH = 200;

function setCookie(cookie: UnlockCookie): string {
  return [
    `${cookie.name}=${cookie.value}`,
    `Path=${cookie.path}`,
    `Expires=${cookie.expires.toUTCString()}`,
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
  ].join("; ");
}

/** One `Set-Cookie` header per gallery path, so both languages stay unlocked (AC-018). */
function withCookies(
  answer: Response,
  cookies: readonly UnlockCookie[],
): Response {
  for (const cookie of cookies)
    answer.headers.append("Set-Cookie", setCookie(cookie));
  return answer;
}

/**
 * Opens a gallery with its password (F-18 AC-012, AC-013, AC-015, AC-023). An unknown link
 * and a wrong password get the same status and body; the unlock cookie is set only here.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> },
): Promise<Response> {
  const { token } = await context.params;
  const body = await readBookingBody(request);
  if (!body.ok) {
    return galleryJson(await body.response.json(), body.response.status);
  }
  const password =
    typeof body.value === "object" && body.value !== null
      ? (body.value as { password?: unknown }).password
      : undefined;
  if (typeof password !== "string" || password.length > MAX_PASSWORD_LENGTH)
    return galleryJson({ error: "invalid_input" }, 400);

  const guard = galleryGuard();
  const result = await openGallery(token, password, {
    repositories: contentRepositories(),
    gateway: paymentGatewayFromEnv(),
    guard,
    now: new Date(),
    address: clientAddress(request),
  });
  switch (result.kind) {
    case "opened":
      return withCookies(galleryJson({ status: "opened" }), result.cookies);
    case "unknown_link":
      return galleryJson(
        { error: "wrong_password", triesLeft: guard.triesLeft(token) },
        401,
      );
    case "wrong_password":
      return galleryJson(
        { error: "wrong_password", triesLeft: result.triesLeft },
        401,
      );
    case "refused":
      return galleryJson(
        { error: "locked", retryAfterSeconds: result.retryAfterSeconds },
        429,
        { "Retry-After": String(result.retryAfterSeconds) },
      );
    case "closed":
      return galleryJson(
        {
          error: "closed",
          language: result.language,
          closesAt: result.closesAt,
        },
        410,
      );
    default:
      return galleryJson({ error: "unavailable" }, 503);
  }
}

const notAllowed = (): Response =>
  new Response(null, {
    status: 405,
    headers: { ...GALLERY_HEADERS, Allow: "POST" },
  });
export {
  notAllowed as GET,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
};
