import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: resolve(
    dirname(fileURLToPath(import.meta.url)),
    "../..",
  ),
  images: { unoptimized: true },
  redirects: () => [
    {
      source: "/:path*",
      has: [{ type: "host", value: "www\\.wildcaninestudios\\.com" }],
      destination: "https://wildcaninestudios.com/:path*",
      permanent: true,
    },
  ],
};

export default nextConfig;
