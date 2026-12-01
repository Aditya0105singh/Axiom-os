import { test, expect } from "@playwright/test";

/**
 * Opt-in (RUN_BENCH=1): runs the full benchmark through the Evaluation Lab UI and waits for results.
 * Use once after each deploy so the landing page and Evaluation Lab show measured numbers:
 *   RUN_BENCH=1 BASE_URL=https://your-app.vercel.app npx playwright test benchmark
 * It writes only benchmark rows; the benchmark itself runs in throwaway sandbox databases.
 */
test.skip(!process.env.RUN_BENCH, "set RUN_BENCH=1 to run the full benchmark");
test.setTimeout(330_000);

test("full benchmark completes and the landing page shows its numbers", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: /Aarav Mehta/ }).click();
  await page.waitForURL("**/automation");
  await page.goto("/evaluation");
  await page.getByRole("button", { name: "Run full benchmark" }).click();
  await expect(page.getByRole("button", { name: /Running/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Run full benchmark" })).toBeVisible({ timeout: 300_000 });
  await page.goto("/");
  await expect(page.getByText(/Latest benchmark run/)).toBeVisible();
  await expect(page.getByText("Unseen phrasings understood").locator("..")).not.toContainText("—");
});
