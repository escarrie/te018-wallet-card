import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Application entièrement dynamique (derrière authentification) : pas de Cache Components.
  cacheComponents: false,
  poweredByHeader: false,
  serverExternalPackages: ["sharp", "postgres"],
  allowedDevOrigins: ["app-e2e", "sw-app", "localhost"],
  experimental: {
    serverActions: { bodySizeLimit: "6mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
