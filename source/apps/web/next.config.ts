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
  // The pages not yet switched to the database read the launch text from
  // `server`'s seed data at request time; T021 (F-07) removes this.
  outputFileTracingIncludes: {
    "/\\[locale\\]/**": ["../../packages/server/seed/content/**/*.md"],
  },
  images: { unoptimized: true },
  // `app/global-not-found.tsx`: the server-rendered 404 page (F-05 AC-022).
  experimental: { globalNotFound: true },
  // Rendered on demand (F-07 AC-019), the locale and policy segments take any
  // value, and a `notFound()` raised while rendering answers with an empty,
  // script-filled document. These addresses go where no route matches, so the
  // server-rendered `app/global-not-found.tsx` answers (F-05 AC-016, AC-022):
  // a first segment that is no language (`/missing.png`, `/api`, which the
  // proxy skips), a page of the site under `/api` (`/api/about`) and a policy
  // outside the D1 list. Any other `api/…` address is left to its routes; a
  // dynamic API route would otherwise lose to these rewrites.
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
          source: "/:first((?!(?:en|es|api)(?:/|$))[^/]+)/:rest*",
          destination: "/en/missing",
        },
        {
          source: `/:locale(en|es)/policies/:policy((?!(?:${policyIds.join("|")})(?:/|$))[^/]+)`,
          destination: "/:locale/missing",
        },
      ],
      fallback: [],
    }),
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
