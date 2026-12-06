// Sign-in addresses with no Auth.js provider: client components may import them.

/** The admin sign-in page; Auth.js's sign-in and error pages (AC-003). */
export const ADMIN_SIGN_IN_PATH = "/admin/sign-in";

/** The `status` value "Sign out" lands with (AC-015). */
export const SIGNED_OUT_STATUS = "signed-out";

/** Where "Sign out" lands: the sign-in page with "You're signed out." */
export const SIGNED_OUT_PATH = `${ADMIN_SIGN_IN_PATH}?status=${SIGNED_OUT_STATUS}`;

/**
 * The request header the proxy sets on every `/admin` request with the
 * asked-for path and query, so the admin frame layout, which is not told the
 * path, can keep it as the "return to" value (AC-004, AC-008).
 */
export const ADMIN_PATH_HEADER = "x-admin-path";
