import { test, expect, type Page } from "@playwright/test";

/**
 * The three examples from the SNH-WD-05 problem statement, typed word for word, with the context a real user
 * would have: records selected in the UI, or the page they are on. Reads only, except the report, which writes
 * a report row into this visitor's own sandbox.
 */

const REASONS = ["Gateway timeout", "Bank unavailable", "Insufficient funds", "Card declined", "Expired card", "Fraud suspected"];

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: /Aarav Mehta/ }).click();
  await page.waitForURL("**/home");
}

async function askAboutSelection(page: Page, text: string) {
  const bar = page.getByRole("region", { name: "Selection actions" });
  await bar.getByRole("textbox", { name: "Objective about the selection" }).fill(text);
  await bar.getByRole("textbox", { name: "Objective about the selection" }).press("Enter");
  await page.waitForURL(/\/workspace\?/);
}

test("“I need to compare these three products.” uses the three selected products", async ({ page }) => {
  await signIn(page);
  await page.goto("/products");
  const boxes = page.getByRole("checkbox", { name: /^Select (?!all)/ });
  const names: string[] = [];
  for (let i = 0; i < 3; i++) {
    names.push((await boxes.nth(i).getAttribute("aria-label"))!.replace(/^Select /, ""));
    await boxes.nth(i).click();
  }
  await askAboutSelection(page, "I need to compare these three products.");
  expect(new URL(page.url()).searchParams.get("sel")!.split(",")).toHaveLength(3);
  await expect(page.getByText("Context: 3 products selected")).toBeVisible();
  // No "which products?" question: the selection is the answer.
  await expect(page.getByText("Which products should AXIOM compare?")).toHaveCount(0);
  await page.getByRole("button", { name: "Run plan" }).click();
  for (const n of names) await expect(page.getByText(n).first()).toBeVisible();
});

test("“Find why this payment failed.” resolves to the selected payment and its recorded reason", async ({ page }) => {
  await signIn(page);
  await page.goto("/payments?status=failed");
  const box = page.getByRole("checkbox", { name: /^Select (?!all)/ }).first();
  const label = (await box.getAttribute("aria-label"))!.replace(/^Select /, "");
  // The reason recorded on this row in the Payments table is what AXIOM must report back.
  const rowText = await box.locator("xpath=ancestor::tr").innerText();
  const reason = REASONS.find((r) => rowText.includes(r));
  expect(reason, rowText).toBeTruthy();
  await box.click();
  await askAboutSelection(page, "Find why this payment failed.");
  const sel = new URL(page.url()).searchParams.get("sel")!;
  expect(sel).toMatch(/^payment:pay_\d+$/);
  const id = sel.split(":")[1];
  await expect(page.getByText("Which payment do you mean?")).toHaveCount(0);
  await expect(page.getByText(new RegExp(`Context: .*${id}|Context: .*${label.split(" ")[0]}`)).first()).toBeVisible();
  await page.getByRole("button", { name: "Run plan" }).click();
  await expect(page.getByText(id).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(reason!).first()).toBeVisible();
});

test("“Prepare this report using last month's data.” from Reports builds last month's report, verified", async ({ page }) => {
  await signIn(page);
  await page.goto("/reports");
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.type("Prepare this report using last month's data.");
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/workspace/);
  await expect(page.getByText(/last month/i).first()).toBeVisible();
  await page.getByRole("button", { name: /^Run plan/ }).click();
  // "Last month" is the previous calendar month in the store's timezone (IST).
  const now = new Date(Date.now() + 5.5 * 3600_000);
  const prev = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15));
  const month = prev.toLocaleString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  await expect(page.getByRole("heading", { name: `Sales report · ${month}` })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Completed and verified against the database")).toBeVisible();
  // The verifier recomputed the totals: categories sum to the report total.
  await expect(page.getByText(/categories sum to the total/).first()).toBeVisible();
});

/**
 * Shortest valid interaction workflow, from three different starting views. The destination is checked in the
 * browser itself: the URL the page was rendered from, the receipt's read-back, and the rows on screen.
 */
test.describe("same objective from different starting views", () => {
  const OBJECTIVE = "Show delivered orders from Pune";

  async function viaPalette(page: Page, text: string) {
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.type(text);
    await page.keyboard.press("Enter");
  }

  async function expectDeliveredPune(page: Page) {
    await page.waitForURL(/\/orders\?.*nav=run_/);
    const url = new URL(page.url());
    expect(url.searchParams.get("status")).toBe("delivered");
    expect(url.searchParams.get("city")).toBe("Pune");
    const receipt = page.getByRole("region", { name: "Opened by AXIOM" });
    await expect(receipt).toContainText("verified");
    await expect(receipt).not.toContainText("not verified");
    const rows = page.locator("tbody tr");
    await expect(rows.first()).toBeVisible();
    for (const t of await rows.allInnerTexts()) {
      expect(t).toContain("Pune");
      expect(t).toContain("Delivered");
    }
    return url.searchParams.get("nav")!;
  }

  test("from Home: one step opens the page with both filters", async ({ page }) => {
    await signIn(page);
    await viaPalette(page, OBJECTIVE);
    const run = await expectDeliveredPune(page);
    await page.goto(`/executions/${run}`);
    await expect(page.getByText("Open the right view").first()).toBeVisible();
  });

  test("from Orders with Delivered set: only the missing city filter is applied", async ({ page }) => {
    await signIn(page);
    await page.goto("/orders?status=delivered");
    await viaPalette(page, OBJECTIVE);
    const run = await expectDeliveredPune(page);
    await page.goto(`/executions/${run}`);
    await expect(page.getByText("Apply the missing filters").first()).toBeVisible();
    await expect(page.getByText(/Stayed on Orders; set city/).filter({ visible: true }).first()).toBeVisible();
  });

  test("from the exact view: zero actions, nothing runs", async ({ page }) => {
    await signIn(page);
    await page.goto("/orders?status=delivered&city=Pune");
    await viaPalette(page, OBJECTIVE);
    await page.waitForURL(/\/workspace\?/);
    await expect(page.getByText("Objective already satisfied")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Run plan/ })).toHaveCount(0);
  });
});
