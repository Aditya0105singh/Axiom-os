import { test, expect, type Locator, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import path from "node:path";

/**
 * Measured interaction benchmark. Playwright drives the real UI both ways from the same start state
 * (Home, same user) and counts every deliberate action through one wrapper: a click, a select, a fill,
 * a key press, or typing a line and pressing Enter (one action). The manual path is the shortest path our
 * own UI offers; nothing is added to it. Time runs from Home to the verified outcome.
 *
 * Opt-in because it writes the results file the Evaluation Lab shows:
 *   RUN_MEASURE=1 npx playwright test interactions
 */
test.skip(!process.env.RUN_MEASURE, "set RUN_MEASURE=1 to measure and update src/engine/benchmark/measured-interactions.json");
test.describe.configure({ mode: "serial" });

type PathResult = { actions: number; log: string[]; ms: number; outcome: string };
type Task = { id: string; task: string; manual: PathResult | null; axiom: PathResult; note: string };
const tasks: Task[] = [];

class Counter {
  log: string[] = [];
  private t0 = Date.now();
  constructor(private page: Page) {}
  async click(l: Locator, what: string) {
    await l.click();
    this.log.push(`click ${what}`);
  }
  async select(l: Locator, value: string, what: string) {
    await l.selectOption(value);
    this.log.push(`select ${what}`);
  }
  async fill(l: Locator, value: string, what: string) {
    await l.fill(value);
    this.log.push(`fill ${what}`);
  }
  async key(k: string, what: string) {
    await this.page.keyboard.press(k);
    this.log.push(`key ${what}`);
  }
  async typeEnter(text: string) {
    await this.page.keyboard.type(text);
    await this.page.keyboard.press("Enter");
    this.log.push(`type + Enter "${text}"`);
  }
  done(outcome: string): PathResult {
    return { actions: this.log.length, log: this.log, ms: Date.now() - this.t0, outcome };
  }
}

async function startAtHome(page: Page) {
  await page.goto("/home");
  await expect(page.getByRole("heading", { name: "What do you want to accomplish?" })).toBeVisible();
}

/** The palette's own path: Ctrl+K, type the objective, Enter. */
async function viaPalette(page: Page, c: Counter, objective: string) {
  await c.key("Control+k", "open command bar");
  await expect(page.getByRole("dialog")).toBeVisible();
  await c.typeEnter(objective);
}

const menu = async (page: Page, c: Counter, label: string, item: string) => {
  await c.click(page.getByRole("button", { name: new RegExp(`^${label}`) }), `${label} filter`);
  await c.click(page.getByRole("menuitem", { name: new RegExp(`^${item}`) }), item);
};

test.beforeAll(async ({ browser }) => {
  // Warm the dev server so compile time isn't counted against whichever path runs first.
  const p = await browser.newPage();
  for (const u of ["/login", "/orders", "/products", "/payments", "/workspace", "/reports"]) await p.goto(u).catch(() => {});
  await p.close();
});

test.beforeEach(async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: /Rohan Iyer/ }).click();
  await page.waitForURL("**/home");
});

test("delivered orders from Pune over ₹50k", async ({ page }) => {
  await startAtHome(page);
  const m = new Counter(page);
  await m.click(page.getByRole("link", { name: "Orders", exact: true }), "Orders in the sidebar");
  await menu(page, m, "Status", "Delivered");
  await m.select(page.getByRole("combobox", { name: "City" }), "Pune", "city Pune");
  await m.fill(page.getByRole("spinbutton", { name: /Minimum total/ }), "50000", "minimum total 50000");
  await m.click(page.getByRole("button", { name: "Apply" }), "Apply");
  await expect(page).toHaveURL(/status=delivered/);
  await expect(page).toHaveURL(/city=Pune/);
  const manualTotal = (await page.getByText(/^\d+–\d+ of [\d,]+$/).textContent())!;
  const manual = m.done(`Orders page: ${manualTotal}`);

  await startAtHome(page);
  const a = new Counter(page);
  await viaPalette(page, a, "delivered orders from Pune over 50000");
  await page.waitForURL(/\/orders\?.*city=Pune/);
  await expect(page).toHaveURL(/status=delivered/);
  const axiomTotal = (await page.getByText(/^\d+–\d+ of [\d,]+$/).textContent())!;
  expect(axiomTotal).toBe(manualTotal);
  tasks.push({ id: "orders", task: "Delivered orders from Pune over ₹50,000", manual, axiom: a.done(`Orders page: ${axiomTotal}`), note: "Same filtered page, same row count both ways." });
});

test("top 3 headphones by revenue and rating", async ({ page }) => {
  await startAtHome(page);
  const m = new Counter(page);
  await m.click(page.getByRole("link", { name: "Products", exact: true }), "Products in the sidebar");
  await menu(page, m, "Category", "Headphones");
  await expect(page).toHaveURL(/category=Headphones/);
  // Default sort is revenue and rating is a column: the top 3 rows answer the question.
  const rows = page.getByRole("row");
  await expect(rows.nth(3)).toBeVisible();
  const manual = m.done("Products table, Headphones, sorted by revenue; rating in its column");

  await startAtHome(page);
  const a = new Counter(page);
  await viaPalette(page, a, "compare the top 3 headphones by revenue and rating");
  await page.waitForURL(/\/workspace/);
  await a.click(page.getByRole("button", { name: /^Run plan/ }), "Run plan");
  await expect(page.getByText(/Leader|leads|Highest/i).first()).toBeVisible({ timeout: 30_000 });
  tasks.push({
    id: "compare",
    task: "Compare the top 3 headphones by revenue and rating",
    manual,
    axiom: a.done("Comparison result naming the leader on each metric"),
    note: "The conventional page is shorter here; AXIOM adds a verified comparison, not fewer clicks.",
  });
});

test("failed payments in the last 24 hours from gateway timeouts", async ({ page }) => {
  await startAtHome(page);
  const m = new Counter(page);
  await m.click(page.getByRole("link", { name: "Payments", exact: true }), "Payments in the sidebar");
  await menu(page, m, "Status", "Failed");
  await menu(page, m, "Period", "24h");
  await menu(page, m, "Reason", "Gateway timeout");
  await expect(page).toHaveURL(/code=gateway_timeout/);
  const manual = m.done("Payments table filtered to failed · 24h · gateway timeout");

  await startAtHome(page);
  const a = new Counter(page);
  await viaPalette(page, a, "show failed payments from the last 24 hours due to gateway timeout");
  await page.waitForURL(/\/(payments|workspace)/);
  if (page.url().includes("/workspace")) {
    await a.click(page.getByRole("button", { name: /^Run plan|^Run \(/ }), "Run plan");
    await expect(page.getByText(/gateway timeout/i).first()).toBeVisible({ timeout: 30_000 });
  } else {
    await expect(page).toHaveURL(/code=gateway_timeout/);
  }
  tasks.push({ id: "payments", task: "Failed payments in the last 24 hours from gateway timeouts", manual, axiom: a.done(page.url().includes("/payments") ? "Same filtered Payments page" : "Diagnosis grouped by cause"), note: "Three dropdown filters by hand versus one sentence." });
});

test("last month's sales report exported as CSV", async ({ page }) => {
  await startAtHome(page);
  const a = new Counter(page);
  await viaPalette(page, a, "prepare last month's sales report with category performance and export it as CSV");
  await page.waitForURL(/\/workspace/);
  await a.click(page.getByRole("button", { name: /^Run plan/ }), "Run plan");
  const link = page.getByRole("link", { name: /CSV/ }).first();
  await expect(link).toBeVisible({ timeout: 30_000 });
  const download = page.waitForEvent("download");
  await a.click(link, "Download CSV");
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.csv$/);
  tasks.push({
    id: "report",
    task: "Last month's sales report, exported as CSV",
    manual: null,
    axiom: a.done(`Report generated and ${file.suggestedFilename()} downloaded`),
    note: "No manual report builder exists in this UI, so there is no conventional path to count.",
  });
});

test.afterAll(async ({ browserName }) => {
  if (!tasks.length) return;
  const out = {
    measuredAt: new Date().toISOString(),
    baseURL: process.env.BASE_URL ?? "http://localhost:3000",
    browser: `${browserName} (${process.env.PW_CHANNEL ?? "msedge"})`,
    method: "Playwright drives the real UI; every click, select, fill, key press, or typed line + Enter counts as one action. Time runs from Home to the verified outcome.",
    tasks,
  };
  writeFileSync(path.join(process.cwd(), "src/engine/benchmark/measured-interactions.json"), JSON.stringify(out, null, 2) + "\n");
});
