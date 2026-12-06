import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_PATH_HEADER } from "./auth/paths";
import { routing } from "./i18n/routing";

const intl = createMiddleware(routing);

// `/en` and `/en/…` would serve a second copy of the English site: send them
// permanently to the same path without `/en`, keeping the query (F-05 AC-018).
const englishPrefix = /^\/en(?=\/|$)/;

const adminArea = /^\/admin(?=\/|$)/;

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  // The English-only admin area (F-08 AC-013): no language prefix, no
  // redirect; only the asked-for path and query are handed to the frame
  // layout, which checks them before using them (AC-004, AC-008).
  if (adminArea.test(pathname)) {
    const headers = new Headers(request.headers);
    headers.set(ADMIN_PATH_HEADER, `${pathname}${search}`);
    return NextResponse.next({ request: { headers } });
  }
  if (englishPrefix.test(pathname)) {
    const target = request.nextUrl.clone();
    target.pathname = pathname.replace(englishPrefix, "") || "/";
    return NextResponse.redirect(target, 308);
  }
  return intl(request);
}

export const config = {
  // The admin area, every path under it included; then everything but the
  // API (the F-03 health check), the admin area, Next's own files and static
  // files (any path with a dot).
  matcher: ["/admin/:path*", "/((?!api(?:/|$)|admin(?:/|$)|_next/|.*\\..*).*)"],
};
