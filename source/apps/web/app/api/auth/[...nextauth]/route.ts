import NextAuth from "next-auth";
import type { NextRequest } from "next/server";
import { adminAuthConfig } from "../../../../auth/config";

interface AuthRouteContext {
  params: Promise<{ nextauth: string[] }>;
}

/**
 * Auth.js's sign-in routes, or 503 with `not_configured` while a sign-in
 * variable is missing; the log line names the variable, never a value
 * (F-08 AC-005).
 */
async function handle(
  request: NextRequest,
  context: AuthRouteContext,
): Promise<Response> {
  const config = adminAuthConfig(process.env);
  if (!config.ok) {
    console.error(`admin sign-in not configured: ${config.variable} missing`);
    return Response.json(
      { error: config.error },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  // Auth.js v4 reads the site's address only from `NEXTAUTH_URL`; it is set
  // from `AUTH_URL` here, the one place the sign-in routes run.
  process.env.NEXTAUTH_URL = config.url;
  const handler: (
    request: NextRequest,
    context: AuthRouteContext,
  ) => Promise<Response> = NextAuth(config.options);
  return handler(request, context);
}

export { handle as GET, handle as POST };
