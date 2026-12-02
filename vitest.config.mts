import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "server-only": path.resolve(import.meta.dirname, "src/test/server-only-stub.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    testTimeout: 60_000,
    hookTimeout: 60_000,
    // Each test file gets its own process and therefore its own in-memory database.
    pool: "forks",
    // Each fork holds a seeded in-memory Postgres; too many at once exhausts memory on a laptop.
    maxWorkers: 3,
  },
});
