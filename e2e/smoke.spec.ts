import { test, expect, type Page } from "@playwright/test";

/** Read-mostly smoke tests: safe to run against the shared live demo (they never execute writes). */

async function signIn(page: Page, who: "Aarav Mehta" | "Priya Nair" | "Rohan Iyer" = "Aarav Mehta") {
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(who) }).click();
  await page.waitForURL("**/home");
}

test("landing page is public and links to the demo", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Stop navigating.");
  await expect(page.getByRole("link", { name: /Experience AXIOM/ }).first()).toBeVisible();
});

test("app pages require a session", async ({ page }) => {
  await page.goto("/overview");
  await expect(page).toHaveURL(/\/login$/);
});

test("sign-in lands on the intent-first Home with problem-statement examples", async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole("heading", { name: "What do you want to accomplish?" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "What do you want to accomplish?" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Compare our top 3 best-selling headphones/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Navigation efficiency" })).toBeVisible();
});

test("an objective typed on Home opens a planned workflow", async ({ page }) => {
  await signIn(page);
  await page.getByRole("textbox", { name: "What do you want to accomplish?" }).fill("show delivered orders from Pune");
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/workspace/);
  await expect(page.getByText(/Open Orders filtered to delivered, in Pune/).first()).toBeVisible();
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
  await page.getByRole("button", { name: /^Build workflow/ }).click();
  await expect(page.getByRole("button", { name: /Run plan|Run \(stops at approvals\)/ })).toBeVisible();
});

test("out-of-scope objectives are refused, not guessed", async ({ page }) => {
  await signIn(page);
  await page.goto("/workspace");
  await page.getByRole("textbox", { name: "Objective" }).fill("book me a flight to Goa");
  await page.getByRole("button", { name: /^Build workflow/ }).click();
  await expect(page.getByText(/isn't supported here|Rejected/).first()).toBeVisible();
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
  test("home and overview have no horizontal scroll", async ({ page }) => {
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

test("navigation receipt survives refresh and back, and a follow-up refines it", async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("show delivered orders from Pune");
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/orders\?.*nav=run_/);
  const receipt = page.getByRole("region", { name: "Opened by AXIOM" });
  await expect(receipt).toContainText("City: Pune");
  await expect(receipt).toContainText("verified");
  await page.reload();
  await expect(receipt).toContainText("verified");
  const first = page.url();
  await page.keyboard.press("Control+k");
  await page.keyboard.type("only above 50000");
  await expect(page.getByRole("dialog").getByText(/\(refined\)/)).toBeVisible();
  await page.keyboard.press("Enter");
  await page.waitForURL(/min=50000.*nav=run_/);
  await expect(receipt).toContainText("Minimum total");
  await expect(receipt).toContainText("City: Pune");
  await page.goBack();
  await page.goBack();
  await expect(page).toHaveURL(first);
  await expect(receipt).toContainText("verified");
});

test("selection bar compares exactly the selected products", async ({ page }) => {
  await signIn(page);
  await page.goto("/products");
  const boxes = page.getByRole("checkbox", { name: /^Select (?!all)/ });
  const names: string[] = [];
  for (let i = 0; i < 3; i++) {
    const label = (await boxes.nth(i).getAttribute("aria-label"))!.replace(/^Select /, "");
    names.push(label);
    await boxes.nth(i).click();
  }
  const bar = page.getByRole("region", { name: "Selection actions" });
  await expect(bar.getByText("3 products selected")).toBeVisible();
  await bar.getByRole("button", { name: "Compare", exact: true }).click();
  await page.waitForURL(/\/workspace\?.*sel=product/);
  const sel = new URL(page.url()).searchParams.get("sel")!;
  expect(sel.split(",")).toHaveLength(3);
  await expect(page.getByText("Context: 3 products selected")).toBeVisible();
  await page.getByRole("button", { name: "Run plan" }).click();
  for (const n of names) await expect(page.getByText(n).first()).toBeVisible();
});

test("order detail separates statuses and 'Why did this fail?' resolves to that order", async ({ page }) => {
  await signIn(page);
  await page.goto("/orders?status=payment_failed");
  const link = page.getByRole("link", { name: /^#\d{5}$/ }).first();
  const num = (await link.textContent())!.replace("#", "");
  await link.click();
  await expect(page.getByText("Fulfilment", { exact: true })).toBeVisible();
  const ask = page.getByRole("region", { name: "Ask AXIOM about this order" });
  await ask.getByRole("textbox").fill("Why did this fail?");
  await ask.getByRole("textbox").press("Enter");
  await page.waitForURL(/\/workspace\?/);
  await expect(page.getByText(`Context: order #${num}`)).toBeVisible();
});
