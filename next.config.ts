import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components left off: every AXIOM screen is per-user and live.
  serverExternalPackages: ["@electric-sql/pglite"],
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
