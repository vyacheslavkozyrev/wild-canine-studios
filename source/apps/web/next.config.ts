import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { navigationIds, policyIds } from "./site/pages";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

// The pages of the locale segment that `/api/<page>` would otherwise render
// with the language `api` (an error, status 500). `/api/services` is left out:
// it is an API route.
const pagesUnderApi = [...navigationIds, "book"].filter(
  (id) => id !== "services",
);

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: resolve(
    dirname(fileURLToPath(import.meta.url)),
    "../..",
  ),
  images: {
    unoptimized: true,
    // The portfolio image route, with its version query (F-10 AC-008).
    localPatterns: [
      { pathname: "/api/portfolio/images/**" },
      { pathname: "/api/admin/portfolio/*/image/*" },
    ],
  },
  // `app/global-not-found.tsx`: the server-rendered 404 page (F-05 AC-022).
  experimental: { globalNotFound: true },
  // Rendered on demand (F-07 AC-019), the locale and policy segments take any
  // value, and a `notFound()` raised while rendering answers with an empty,
  // script-filled document. These addresses go where no route matches, so the
  // server-rendered `app/global-not-found.tsx` answers (F-05 AC-016, AC-022):
  // a first segment that is no language and not the English-only admin area
  // (`/missing.png`, `/api`, which the proxy skips; `/admin` is kept, F-08
  // D3), a page of the site under `/api` (`/api/about`) and a policy outside
  // the D1 list. Any other `api/…` or `admin/…` address is left to its routes;
  // a dynamic route would otherwise lose to these rewrites.
  rewrites: () =>
    Promise.resolve({
      beforeFiles: [],
      afterFiles: [
        { source: "/api", destination: "/en/missing" },
        {
          source: `/api/:page(${pagesUnderApi.join("|")})`,
          destination: "/en/missing",
        },
        {
          source: "/:first((?!(?:en|es|api|admin)(?:/|$))[^/]+)/:rest*",
          destination: "/en/missing",
        },
        {
          source: `/:locale(en|es)/policies/:policy((?!(?:${policyIds.join("|")})(?:/|$))[^/]+)`,
          destination: "/:locale/missing",
        },
      ],
      fallback: [],
    }),
  // The signing page's address carries a secret token: no referrer, no
  // cache and no index, for both languages (F-15 AC-018, AC-042).
  headers: () =>
    Promise.resolve([
      {
        source: "/:locale(es)?/release/:token",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ]),
  redirects: () => [
    {
      source: "/:path*",
      has: [{ type: "host", value: "www\\.wildcaninestudios\\.com" }],
      destination: "https://wildcaninestudios.com/:path*",
      permanent: true,
    },
  ],
};

export default withNextIntl(nextConfig);
