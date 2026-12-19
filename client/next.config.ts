import type { NextConfig } from "next";

const apiOrigin =
  process.env.API_ORIGIN ??
  (process.env.NODE_ENV === "production" ? undefined : "http://localhost:3001");

if (!apiOrigin) {
  throw new Error("API_ORIGIN must be configured for production");
}

const parsedApiOrigin = new URL(apiOrigin);

if (
  !["http:", "https:"].includes(parsedApiOrigin.protocol) ||
  parsedApiOrigin.username ||
  parsedApiOrigin.password ||
  parsedApiOrigin.pathname !== "/" ||
  parsedApiOrigin.search ||
  parsedApiOrigin.hash
) {
  throw new Error("API_ORIGIN must be an HTTP(S) origin");
}
if (
  process.env.NODE_ENV === "production" &&
  parsedApiOrigin.protocol !== "https:"
) {
  throw new Error("Production API_ORIGIN must use HTTPS");
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${parsedApiOrigin.origin}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
