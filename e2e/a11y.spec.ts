import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/** Automated accessibility checks (axe-core, WCAG 2.1 A/AA rules). Fails on serious or critical violations. */
const PAGES = ["/home", "/workspace", "/approvals", "/payments", "/orders", "/audit", "/settings", "/overview", "/executions", "/evaluation", "/data", "/demo/summary"];

test.beforeEach(async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: /Aarav Mehta/ }).click();
  await page.waitForURL("**/home");
});

for (const path of PAGES) {
  test(`no serious accessibility violations on ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(600); // let entrance animations settle (opacity affects contrast checks)
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    const summary = bad.map((v) => `${v.id} (${v.impact}): ${v.nodes.length}× e.g. ${v.nodes[0]?.target.join(" ")} — ${v.nodes[0]?.failureSummary?.split("\n")[1] ?? ""}`);
    expect(summary, summary.join("\n")).toEqual([]);
  });
}

test("landing and login have no serious accessibility violations", async ({ page, context }) => {
  await context.clearCookies();
  for (const path of ["/", "/login"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(800);
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(bad.map((v) => `${path} ${v.id}: ${v.nodes.length}× ${v.nodes[0]?.target.join(" ")}`)).toEqual([]);
  }
});

test("dark theme has no serious contrast violations on Home, Activity log and settings", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  for (const path of ["/home", "/audit", "/settings"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(600);
    const r = await new AxeBuilder({ page }).withTags(["wcag2aa"]).analyze();
    const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(bad.map((v) => `${path} ${v.id}: ${v.nodes.length}× ${v.nodes[0]?.target.join(" ")}`)).toEqual([]);
  }
});

test("keyboard users reach navigation with a visible focus ring", async ({ page }) => {
  await page.goto("/home");
  await page.waitForLoadState("networkidle");
  for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
  const focus = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    const cs = el ? getComputedStyle(el) : null;
    return { tag: el?.tagName, label: el?.getAttribute("aria-label") ?? el?.textContent?.trim().slice(0, 40), outline: cs?.outlineStyle, width: cs?.outlineWidth, shadow: cs?.boxShadow };
  });
  expect(focus.tag).toMatch(/^(A|BUTTON)$/);
  expect(focus.outline !== "none" || (focus.shadow && focus.shadow !== "none")).toBe(true);
});

test("IntentLens and Intent Studio have no serious violations with a real plan loaded", async ({ page }) => {
  test.setTimeout(90_000);
  const axe = async () => {
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(800);
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes[0]?.target.join(" ")}`);
  };
  await page.goto("/intentlens");
  await page.getByRole("button", { name: /Plan the flagship and open IntentLens/ }).click();
  await page.waitForURL(/\/intentlens\?plan=pln_/);
  // As the Analyst, removing the approver makes the retry requirement unreachable: a partial outcome.
  await page.getByRole("switch", { name: /Approver available/ }).click();
  await expect(page.getByText(/Partial: \d of \d requirements/)).toBeVisible();
  await expect(page.getByText(/0 rows changed across 5 tables/)).toBeVisible();
  expect(await axe()).toEqual([]);
  const plan = new URL(page.url()).searchParams.get("plan");
  await page.goto(`/studio?plan=${plan}`);
  await expect(page.getByText(/Considered and rejected/i)).toBeVisible();
  expect(await axe()).toEqual([]);
});
