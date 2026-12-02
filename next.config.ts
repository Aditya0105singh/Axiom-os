import type { NextConfig } from "next";
import { execSync } from "node:child_process";

/** Short git SHA of this build, shown next to benchmark results. */
function version() {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7);
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "";
  }
}

const nextConfig: NextConfig = {
  // Cache Components left off: every AXIOM screen is per-user and live.
  // The floating dev-tools badge overlaps the sidebar avatar; errors still show in the overlay.
  devIndicators: false,
  env: { AXIOM_VERSION: version() },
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
