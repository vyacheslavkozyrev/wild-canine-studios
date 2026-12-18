import { createHmac, timingSafeEqual } from "node:crypto";

// The signed form-open timestamp of the review form (F-22 AC-017): the read
// function signs the moment the form was opened, and the submit checks the
// signature and how long the form was open. Signed with the gallery secret
// (`GALLERY_COOKIE_SECRET`, passed in by the caller). Never logged.

function signature(openedMs: number, secret: string): string {
  return createHmac("sha256", secret)
    .update(`review-form:${openedMs}`, "utf8")
    .digest("base64url");
}

/** `<milliseconds>.<signature>` for the moment the form was opened. */
export function signFormOpened(now: Date, secret: string): string {
  const openedMs = now.getTime();
  return `${openedMs}.${signature(openedMs, secret)}`;
}

/** The moment a stamp holds, or `undefined` when it is malformed or forged. */
export function readFormOpened(
  stamp: string,
  secret: string,
): Date | undefined {
  const [ms = "", sig = "", ...rest] = stamp.split(".");
  if (rest.length > 0 || !/^\d{1,16}$/.test(ms)) return undefined;
  const openedMs = Number(ms);
  const expected = Buffer.from(signature(openedMs, secret), "utf8");
  const actual = Buffer.from(sig, "utf8");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual))
    return undefined;
  return new Date(openedMs);
}
