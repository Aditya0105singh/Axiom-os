import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components left off: every AXIOM screen is per-user and live.
  // The floating dev-tools badge overlaps the sidebar avatar; errors still show in the overlay.
  devIndicators: false,
  serverExternalPackages: ["@electric-sql/pglite"],
  // Read from disk at runtime: SQL migrations (sandbox databases for benchmarks/challenges) and PGlite's
  // WebAssembly + data bundle. Serverless file tracing can't see these, so include them explicitly.
  outputFileTracingIncludes: {
    "/**": ["./drizzle/**/*", "./node_modules/@electric-sql/pglite/dist/**/*.{wasm,data}"],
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
