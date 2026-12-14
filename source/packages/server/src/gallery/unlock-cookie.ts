import { createHmac, timingSafeEqual } from "node:crypto";
import { cookieExpiry } from "@wcs/core";

export const GALLERY_COOKIE_NAME = "wcs_gallery";

type Payload = { b: string; v: number; e: number };

function sign(body: string, key: string): Buffer {
  return createHmac("sha256", key).update(body).digest();
}

export type UnlockCookie = {
  readonly name: string;
  readonly value: string;
  readonly expires: Date;
  readonly httpOnly: true;
  readonly secure: true;
  readonly sameSite: "lax";
  readonly path: string;
};

/**
 * The signed unlock cookie of one gallery: it names the booking, the password version and the
 * expiry, never the password. It lasts 12 hours at most and never past the close date.
 * `path` is the gallery path the cookie is scoped to. Returns undefined when the close date
 * has passed.
 */
export function signUnlock(
  input: {
    bookingId: string;
    passwordVersion: number;
    closesAt: Date;
    path: string;
  },
  key: string,
  now: Date,
): UnlockCookie | undefined {
  const expiry = cookieExpiry(now, input.closesAt);
  if (!expiry.ok) return undefined;
  const payload: Payload = {
    b: input.bookingId,
    v: input.passwordVersion,
    e: expiry.value.getTime(),
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return {
    name: GALLERY_COOKIE_NAME,
    value: `${body}.${sign(body, key).toString("base64url")}`,
    expires: expiry.value,
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: input.path,
  };
}

/**
 * True when the cookie value is ours, belongs to the booking, carries the current password
 * version and has not expired. A changed password (a new version) ends every older cookie.
 */
export function readUnlock(
  value: string | undefined,
  key: string,
  expected: { bookingId: string; passwordVersion: number },
  now: Date,
): boolean {
  if (value === undefined) return false;
  const [body, mac, ...rest] = value.split(".");
  if (body === undefined || mac === undefined || rest.length > 0) return false;
  const given = Buffer.from(mac, "base64url");
  const wanted = sign(body, key);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted))
    return false;
  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return false;
  }
  if (typeof payload !== "object" || payload === null) return false;
  const { b, v, e } = payload as Partial<Payload>;
  return (
    b === expected.bookingId &&
    v === expected.passwordVersion &&
    typeof e === "number" &&
    e > now.getTime()
  );
}
