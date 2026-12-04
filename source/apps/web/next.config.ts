import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: resolve(
    dirname(fileURLToPath(import.meta.url)),
    "../..",
  ),
  images: { unoptimized: true },
  // `app/global-not-found.tsx`: the server-rendered 404 page (F-05 AC-022).
  experimental: { globalNotFound: true },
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
