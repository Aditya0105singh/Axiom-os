import { test, expect, type Browser, type Page } from "@playwright/test";

/** B5: two visitors, two sandboxes. One visitor's reset never touches the other's runs. Writes only to sandboxes. */

async function visitor(browser: Browser, who: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(who) }).click();
  await page.waitForURL("**/home", { timeout: 60_000 });
  return { ctx, page };
}

async function runObjective(page: Page, text: string) {
  await page.goto("/workspace");
  await page.getByRole("textbox", { name: "Objective" }).fill(text);
  await page.getByRole("button", { name: /^Build workflow/ }).click();
  // A single-step navigation objective runs on its own; anything else waits for Run.
  const run = page.getByRole("button", { name: /Run plan|Run \(stops at approvals\)/ });
  const verified = page.getByText(/Run verified/).first();
  await expect(run.or(verified).first()).toBeVisible({ timeout: 30_000 });
  if (!(await verified.isVisible())) await run.click();
  await expect(verified).toBeVisible({ timeout: 30_000 });
}

test("visitor B's reset leaves visitor A's runs untouched", async ({ browser }) => {
  test.setTimeout(180_000);
  const a = await visitor(browser, "Aarav Mehta");
  const b = await visitor(browser, "Rohan Iyer");
  const objective = `show delivered orders from Pune over ₹${10_000 + Math.floor(Math.random() * 1000)}`;

  await runObjective(a.page, objective);
  await a.page.goto("/executions");
  await expect(a.page.getByText(objective).first()).toBeVisible();

  await b.page.goto("/executions");
  await expect(b.page.getByText(objective)).toHaveCount(0);
  const reset = await b.ctx.request.post("/api/demo/reset");
  expect(reset.ok()).toBe(true);
  const body = await reset.json();
  expect(body.sandbox).toMatch(/^sbx_[a-f0-9]{16}$/);

  await a.page.goto("/executions");
  await expect(a.page.getByText(objective).first()).toBeVisible();

  const aCookies = await a.ctx.cookies();
  const bCookies = await b.ctx.cookies();
  const sbx = (c: { name: string; value: string }[]) => c.find((x) => x.name === "axiom_sbx")?.value.split(".")[0];
  expect(sbx(aCookies)).toBeTruthy();
  expect(sbx(aCookies)).not.toBe(sbx(bCookies));
  await a.ctx.close();
  await b.ctx.close();
});
