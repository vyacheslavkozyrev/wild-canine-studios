// Sign-in addresses with no Auth.js provider: client components may import them.

/** The admin sign-in page; Auth.js's sign-in and error pages (AC-003). */
export const ADMIN_SIGN_IN_PATH = "/admin/sign-in";

/** The `status` value "Sign out" lands with (AC-015). */
export const SIGNED_OUT_STATUS = "signed-out";

/** Where "Sign out" lands: the sign-in page with "You're signed out." */
export const SIGNED_OUT_PATH = `${ADMIN_SIGN_IN_PATH}?status=${SIGNED_OUT_STATUS}`;
