import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";

const intl = createMiddleware(routing);

// `/en` and `/en/…` would serve a second copy of the English site: send them
// permanently to the same path without `/en`, keeping the query (F-05 AC-018).
const englishPrefix = /^\/en(?=\/|$)/;

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (englishPrefix.test(pathname)) {
    const target = request.nextUrl.clone();
    target.pathname = pathname.replace(englishPrefix, "") || "/";
    return NextResponse.redirect(target, 308);
  }
  return intl(request);
}

export const config = {
  // Everything but the API (the F-03 health check), the English-only admin
  // area (F-08 AC-013: no language prefix, no redirect), Next's own files and
  // static files (any path with a dot).
  matcher: ["/((?!api(?:/|$)|admin(?:/|$)|_next/|.*\\..*).*)"],
};
