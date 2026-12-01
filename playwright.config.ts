import { defineConfig, devices } from "@playwright/test";

/**
 * Smoke tests. Locally they reuse (or start) the dev server; against a deployment set BASE_URL:
 *   BASE_URL=https://your-app.vercel.app npx playwright test
 * Uses the installed Microsoft Edge (channel "msedge") so no browser download is needed;
 * set PW_CHANNEL=chromium after `npx playwright install chromium` to use Playwright's own build.
 */
const baseURL = process.env.BASE_URL ?? "http://localhost:3000";
const channel = process.env.PW_CHANNEL ?? "msedge";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: { baseURL, trace: "retain-on-failure", ...devices["Desktop Chrome"], channel: channel === "chromium" ? undefined : channel },
  webServer: process.env.BASE_URL ? undefined : { command: "npm run dev", url: baseURL, reuseExistingServer: true, timeout: 180_000 },
});
