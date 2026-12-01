import { test, expect, type Page } from "@playwright/test";

/** Read-mostly smoke tests: safe to run against the shared live demo (they never execute writes). */

async function signIn(page: Page, who: "Aarav Mehta" | "Priya Nair" | "Rohan Iyer" = "Aarav Mehta") {
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(who) }).click();
  await page.waitForURL("**/automation");
}

test("landing page is public and links to the demo", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Stop navigating.");
  await expect(page.getByRole("link", { name: /Launch the demo/ }).first()).toBeVisible();
});

test("app pages require a session", async ({ page }) => {
  await page.goto("/overview");
  await expect(page).toHaveURL(/\/login$/);
});

test("sign-in lands on the automation hub with live domains", async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole("heading", { name: "Automation", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Payment recovery" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Pause all writes|Resume writes/ })).toBeVisible();
});

test("overview shows live metrics and the action queue", async ({ page }) => {
  await signIn(page);
  await page.goto("/overview");
  await expect(page.getByRole("heading", { name: "Operations overview" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Action queue" })).toBeVisible();
  await expect(page.getByText("Failed payments · 24h")).toBeVisible();
});

test("an objective compiles into a plan without executing anything", async ({ page }) => {
  await signIn(page);
  await page.goto("/workspace");
  await page.getByRole("textbox", { name: "Objective" }).fill("Investigate failed payments in the last 24 hours");
  await page.getByRole("button", { name: "Plan objective" }).click();
  await expect(page.getByRole("button", { name: /Run plan|Run \(stops at approvals\)/ })).toBeVisible();
});

test("out-of-scope objectives are refused, not guessed", async ({ page }) => {
  await signIn(page);
  await page.goto("/workspace");
  await page.getByRole("textbox", { name: "Objective" }).fill("book me a flight to Goa");
  await page.getByRole("button", { name: "Plan objective" }).click();
  await expect(page.getByText(/Not supported|Rejected/).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Run plan/ })).toHaveCount(0);
});

test("payment inspector opens from the table and closes with Escape", async ({ page }) => {
  await signIn(page);
  await page.goto("/payments?status=failed&range=24h");
  await page.getByRole("link", { name: /^Inspect pay_/ }).first().click();
  const panel = page.getByRole("complementary", { name: /inspector/ });
  await expect(panel).toBeVisible();
  await expect(panel.getByText("Sandbox gateway attempts")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
});

test("analyst sees permission limits in settings", async ({ page }) => {
  await signIn(page);
  await page.goto("/settings?tab=team");
  await expect(page.getByRole("heading", { name: "Roles and permissions" })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "payments.retry" })).toBeVisible();
});

test.describe("phone width", () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test("automation hub and overview have no horizontal scroll", async ({ page }) => {
    await signIn(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await page.goto("/overview");
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(sw).toBeLessThanOrEqual(375);
  });
});

test("activity log filters by domain and exports CSV", async ({ page }) => {
  await signIn(page);
  await page.goto("/audit?domain=payments");
  await expect(page.getByRole("heading", { name: "Activity log", level: 1 })).toBeVisible();
  const res = await page.request.get("/api/audit/csv?domain=payments");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/csv");
  const lines = (await res.text()).trim().split("\n");
  expect(lines[0]).toContain("id,created_at,actor,action");
  for (const l of lines.slice(1)) expect(l).toMatch(/,(payments|approvals)\.[a-z_]+,/);
});

test("a manager can replay a draft automation policy in the sandbox", async ({ page }) => {
  await signIn(page, "Priya Nair");
  await page.goto("/settings?tab=ai");
  await expect(page.getByRole("heading", { name: "Permissions by capability" })).toBeVisible();
  await page.getByRole("radiogroup", { name: /Autonomy for Export report/ }).getByRole("radio", { name: "Recommend" }).click();
  await page.getByRole("button", { name: "Test in sandbox" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Sandbox results" })).toBeVisible();
  await expect(dialog.getByText("Export report:")).toBeVisible();
  await dialog.getByRole("button", { name: "Keep editing" }).click();
});

test("command palette opens with Ctrl+K and previews an objective without running it", async ({ page }) => {
  await signIn(page);
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await page.keyboard.type("retry failed payments from yesterday");
  await expect(dialog.getByText(/Understood|Needs a detail/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});
