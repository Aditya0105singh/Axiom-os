import { test, expect, type Page } from "@playwright/test";
import { TOUR_STEPS } from "../src/lib/tour/scenario";
import { expectedOutcomes } from "../src/server/seed/expected";

/**
 * The guided demo, end to end, as a first-time visitor takes it. Steps come from the same definition the in-app
 * tour renders (src/lib/tour/scenario.ts), and the expected numbers from the Golden Demo Scenario
 * (src/server/seed/expected.ts). The demo video is recorded from this test, so a failed assertion stops the recording.
 *
 * The visitor's own actions (Run, role switch, fault injection, Approve) go through the app's real controls.
 * TOUR_PAUSE_MS slows the walk-through for recording.
 */

const pause = Number(process.env.TOUR_PAUSE_MS ?? 0);
const linger = (page: Page, f = 1) => (pause ? page.waitForTimeout(pause * f) : Promise.resolve());

async function walkThrough(page: Page) {
  test.setTimeout(300_000 + pause * 40);
  const e = expectedOutcomes(new Date());
  const card = page.getByRole("complementary", { name: "Guided demo" });
  const next = card.getByRole("button", { name: /^(Next|Finish)/ });

  await page.goto("/");
  await linger(page);
  await page.getByRole("button", { name: /Guided demo/ }).click();

  for (const s of TOUR_STEPS) {
    await expect(card.getByRole("heading", { name: s.title })).toBeVisible({ timeout: 30_000 });
    await expect(card).toContainText(s.req);
    await expect(page.locator(`[data-tour="${s.target}"]`).first()).toHaveClass(/tour-target/, { timeout: 30_000 });
    await linger(page);

    if (s.id === "permissions") {
      // Nothing has run yet, so the tour can't move on by itself.
      await expect(next).toBeDisabled();
      await page.locator('[data-tour="run"]').click();
      await expect(card.getByRole("status")).toContainText("handed to Finance", { timeout: 60_000 });
    }

    if (s.id === "finance") {
      await expect(page.locator('[data-tour="approval"]')).toContainText("lacks payments.retry");
      await expect(next).toBeDisabled();
      await linger(page);
      await card.getByRole("button", { name: "Switch to Finance Manager" }).click();
      await expect(card.getByRole("status")).toContainText("Finance Manager", { timeout: 30_000 });
      await expect(page.locator('[data-tour="approve"]')).toContainText(`retry ${e.eligible}`, { timeout: 30_000 });
    }

    if (s.id === "recovery") {
      const controls = page.locator('[data-tour="sandbox-controls"]');
      await controls.getByRole("button", { name: /Sandbox controls/ }).click();
      await controls.getByRole("button", { name: /Lost responses/ }).click();
      await linger(page);
      await page.locator('[data-tour="approve"]').click();
      await expect(card.getByRole("status")).toContainText(`${e.recovered} charged · ${e.declinedOnRetry} declined · 3 recovered from lost responses`, { timeout: 90_000 });
    }

    if (s.id === "results") {
      const life = page.locator('[data-tour="lifecycle"]');
      await expect(life).toContainText("Objective achieved");
      await expect(life).toContainText(`${e.recovered} of ${e.eligible}`);
      await linger(page);
      // Every figure opens its records, and they add up to the headline.
      await life.getByRole("link", { name: /^Recovered/ }).click();
      await expect(page.getByText(`Adds up to the headline (${e.recovered} · ₹${e.recoveredAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })})`)).toBeVisible();
      await expect(page.locator("tbody tr")).toHaveCount(e.recovered);
      await linger(page, 2);
      // Back to an earlier step and forward again: nothing is re-run or re-approved.
      await card.getByRole("button", { name: "Back" }).click();
      await expect(card.getByRole("heading", { name: "Approve under a gateway fault" })).toBeVisible();
      await expect(next).toBeEnabled();
      await next.click();
      await expect(card.getByRole("heading", { name: s.title })).toBeVisible();
      await expect(page.locator('[data-tour="lifecycle"]')).toContainText(`${e.recovered} of ${e.eligible}`, { timeout: 30_000 });
    }

    if (s.id === "navigation") await expect(page.locator('[data-tour="zero-action"]')).toContainText("Objective already satisfied");

    await expect(next).toBeEnabled({ timeout: 30_000 });
    await next.click();
  }

  await page.waitForURL(/\/demo\/summary/);
  await expect(page.getByText("9 of 9 verified")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(`${e.recovered} charged`)).toBeVisible();
  await linger(page, 3);

  // Exit returns to the visitor's own sandbox; the demo card is gone.
  await page.getByRole("button", { name: "Exit demo" }).click();
  await page.waitForURL(/\/home/);
  await expect(card).toHaveCount(0);
}

test("guided demo: eleven steps on real state, outcomes as the scenario predicts", async ({ page }) => {
  await walkThrough(page);
});

test.describe("on a phone", () => {
  test.skip(!!process.env.TOUR_PAUSE_MS, "the recording uses the desktop run");
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test("guided demo works the same at phone width", async ({ page }) => {
    await walkThrough(page);
  });
});
