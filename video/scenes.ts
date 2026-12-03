/**
 * The demo video, scene by scene: what is said, what is captioned, and what Playwright does while it is said.
 * Every figure spoken or shown comes from the Demo Evidence Manifest (video/demo-evidence.json, built by
 * video/build-manifest.ts), and each scene asserts the app shows that figure before the take is kept.
 */
import { expect, type Browser, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { TOUR_OBJECTIVE } from "../src/lib/tour/scenario";
import type { Ctx } from "./record";

export const VOICE = process.env.VOICE ?? "am_michael";
const M = JSON.parse(readFileSync(path.join(__dirname, "demo-evidence.json"), "utf8"));

export type Scene = {
  id: string;
  title: string;
  /** Problem-statement requirements this scene demonstrates (for requirement-timestamps.md). */
  reqs: string[];
  /** `text` is captioned; `say` (if given) is what the narrator reads, spelled for the voice. */
  lines: { text: string; say?: string }[];
  setup?: (page: Page, base: string) => Promise<void>;
  run: (c: Ctx) => Promise<void>;
  tail?: number;
};

/** Values carried from one scene to the next (the plan and run the earlier scenes created). */
export const observed: Record<string, string | number> = {};

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const lakh = (n: number) => `${(n / 1e5).toFixed(1)} lakh`;
const WORD: Record<number, string> = { 0: "zero", 1: "one", 2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight", 9: "nine", 10: "ten", 12: "twelve", 13: "thirteen", 15: "fifteen", 20: "twenty", 27: "twenty-seven", 38: "thirty-eight", 40: "forty", 90: "ninety", 93: "ninety-three" };
const w = (n: number) => WORD[n] ?? String(n);
const P = M.payments;
const PL = M.planner;
const B = M.benchmark;
const N = M.navigation;
const set = (page: Page, p: object) => page.evaluate((x) => (window as unknown as { __axv: { set: (p: object) => void } }).__axv.set(x), p);
const file = (name: string) => pathToFileURL(path.join(__dirname, name)).href;
const origin = (p: Page) => new URL(p.url()).origin;

async function signIn(page: Page, base: string) {
  await page.goto(`${base}/login`);
  await page.getByRole("button", { name: /Aarav Mehta/ }).click();
  await page.waitForURL("**/home");
}
async function palette(c: Ctx, text: string) {
  await c.key("Ctrl K");
  await c.page.keyboard.press("Control+k");
  await expect(c.page.getByRole("dialog")).toBeVisible();
  await c.type(text);
  await c.key("Enter");
  await c.page.keyboard.press("Enter");
  setTimeout(() => void c.key("").catch(() => {}), 700);
}
async function switchRole(c: Ctx, label: string) {
  const p = c.page;
  await c.point(p.getByRole("button", { name: /Account menu/ }).first(), { click: true, hover: 250 });
  await c.point(p.getByRole("menuitem", { name: label }), { click: true, hover: 300 });
  await expect(p.getByRole("button", { name: new RegExp(`${label}\\. Account menu`) }).first()).toBeVisible({ timeout: 30_000 });
}
async function switchRoleQuiet(page: Page, label: string) {
  const btn = page.getByRole("button", { name: /Account menu/ }).first();
  if ((await btn.getAttribute("aria-label"))?.includes(label)) return;
  await btn.click();
  await page.getByRole("menuitem", { name: label }).click();
  await expect(page.getByRole("button", { name: new RegExp(`${label}\\. Account menu`) }).first()).toBeVisible({ timeout: 30_000 });
}
async function ask(c: Ctx, text: string) {
  const bar = c.page.getByRole("region", { name: "Selection actions" });
  const box = bar.getByRole("textbox", { name: "Objective about the selection" });
  await c.point(box, { click: true });
  await c.type(text);
  await c.page.keyboard.press("Enter");
  await c.page.waitForURL(/\/workspace\?/, { timeout: 30_000 });
}

const REASONS = ["Gateway timeout", "Bank unavailable", "Card declined", "Insufficient funds", "Fraud suspected", "Expired card"];

/** Takes real screenshots of the live app with phone emulation, for the showcase's phone shot. */
async function phoneShots(browser: Browser, base: string) {
  const out = path.join(__dirname, "out", "tmp");
  let guide = { gx: 0.5, gy: 0.2 };
  for (const scheme of ["light", "dark"] as const) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, colorScheme: scheme, locale: "en-IN", timezoneId: "Asia/Kolkata" });
    // The app defaults to light and remembers the user's choice (next-themes, key "theme").
    await ctx.addInitScript((t) => localStorage.setItem("theme", t), scheme);
    const page = await ctx.newPage();
    await signIn(page, base);
    if (scheme === "dark") await page.goto(`${base}/overview`);
    await expect(page.getByRole("heading", { name: scheme === "light" ? "What do you want to accomplish?" : "Operations overview" }).first()).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(1500);
    if (scheme === "light") {
      const b = (await page.getByRole("button", { name: "Start guided demo" }).first().boundingBox())!;
      guide = { gx: (b.x + b.width / 2) / 390, gy: (b.y + b.height / 2) / 844 };
    }
    await page.screenshot({ path: path.join(out, `phone-${scheme}.png`) });
    await ctx.close();
  }
  return guide;
}

/** A short montage of the rest of the app: real pages, real clicks, one small title each. */
const SHOWCASE: Scene = {
  id: "s10b-showcase",
  title: "The complete application",
  reqs: [],
  lines: [
    { text: "AXIOM is also a complete operations app: a live dashboard with stock alerts, order records, and the review tasks it created.", say: "Axiom is also a complete operations app. A live dashboard with stock alerts, order records, and the review tasks it created." },
    { text: "It works on a phone, in light or dark, with a guided demo for first-time visitors." },
  ],
  setup: async (page, base) => {
    observed.phoneGuide = JSON.stringify(await phoneShots(page.context().browser()!, base));
    if (!/\/(home|overview|workspace|reports)/.test(page.url())) await signIn(page, base);
    // Recorded on its own, this scene needs the review tasks the payment objective creates: run it first (off camera).
    await page.goto(`${base}/tasks?mine=0`);
    if (await page.getByText("No open tasks").isVisible()) {
      await page.goto(`${base}/workspace?q=${encodeURIComponent(TOUR_OBJECTIVE)}`);
      await expect(page.getByText("Why this plan").first()).toBeVisible({ timeout: 60_000 });
      await page.locator('[data-tour="run"]').click();
      await expect(page.getByText("Objective awaiting Finance approval")).toBeVisible({ timeout: 90_000 });
    }
    await page.goto(`${base}/overview`);
    await expect(page.getByRole("heading", { name: "Revenue, last 30 days" })).toBeVisible({ timeout: 30_000 });
    await set(page, { card: null, stage: -1, chip: "" });
  },
  run: async (c) => {
    const p = c.page;
    await c.chip("Operations overview");
    await c.line(0);
    await c.point(p.getByRole("heading", { name: "Revenue, last 30 days" }), { hover: 200 });
    await c.chip("Overview · stock alerts");
    await c.point(p.getByText("Stock exceptions").first(), { hover: 500 });
    await c.chip("Orders · order record");
    const order = p.locator('main a[href^="/orders/"]').first();
    await expect(order).toBeVisible({ timeout: 30_000 });
    await c.point(order, { click: true, hover: 150 });
    await p.waitForURL(/\/orders\/[^/?]+$/, { timeout: 30_000 });
    await expect(p.getByRole("heading").first()).toBeVisible();
    await c.point({ x: 760, y: 330 }, { hover: 120 });
    await c.point(p.getByRole("link", { name: "Tasks", exact: true }).first(), { click: true });
    await p.waitForURL(/\/tasks/);
    await c.chip("Tasks · review queue");
    await expect(p.getByRole("heading", { name: "Tasks" }).first()).toBeVisible();
    await c.point(p.getByRole("button", { name: /^Assigned/ }), { click: true, hover: 100 });
    await c.point(p.getByRole("menuitem", { name: /^Every role/ }), { click: true, hover: 100 });
    await p.waitForURL(/\/tasks\?.*mine=0/, { timeout: 30_000 });
    await expect(p.getByText("No open tasks")).toHaveCount(0);
    const task = p.locator("main li").first();
    await expect(task).toBeVisible({ timeout: 30_000 });
    observed.showcaseTasks = (await p.locator("main").innerText()).replace(/\s+/g, " ").slice(0, 160);
    await c.point(task, { hover: 250 });
    const g = JSON.parse(String(observed.phoneGuide)) as { gx: number; gy: number };
    await p.goto(`${file("phones.html")}?gx=${g.gx.toFixed(4)}&gy=${g.gy.toFixed(4)}`);
    await set(p, { card: null, stage: -1 });
    await c.chip("On a phone · light and dark");
    await c.line(1);
    await c.point(p.locator("#guide"), { hover: 900 });
    await c.point(p.locator("#dark"), { hover: 300 });
  },
  tail: 0.3,
};

export const SCENES: Scene[] = [
  {
    id: "s01-everyday",
    title: "The everyday problem",
    reqs: ["Intent interpretation", "Shortest valid workflow"],
    lines: [
      { text: "Imagine you want to find some specific orders on a website." },
      { text: `Normally, you find the page, then filter after filter: ${N.manualActions} steps.`, say: `Normally, you find the page, then filter after filter. ${w(N.manualActions)} steps.` },
      { text: "But what if you could simply tell the website what you want?" },
      { text: `AXIOM opens the right page with every filter applied, and checks it. ${N.axiomActions} steps instead of ${N.manualActions}.`, say: `Axiom opens the right page with every filter applied, and checks it. ${w(N.axiomActions)} steps, instead of ${w(N.manualActions)}.` },
    ],
    setup: async (page, base) => {
      await signIn(page, base);
      await page.goto(`${base}/home`);
      await expect(page.getByRole("heading", { name: "What do you want to accomplish?" })).toBeVisible();
      await set(page, { x: 1100, y: 420, chip: "", cap: "", card: null, stage: -1, key: "" });
    },
    run: async (c) => {
      const p = c.page;
      await c.chip("The usual way · menus and filters");
      let n = 0;
      const count = () => c.card({ kicker: "The usual way", items: [{ value: String(++n), label: n === 1 ? "step" : "steps" }], foot: "Delivered orders · Pune · over ₹50,000" });
      await c.line(0);
      await c.point(p.getByRole("link", { name: "Orders", exact: true }), { click: true });
      await count();
      await p.waitForURL(/\/orders/);
      await c.line(1);
      await c.point(p.getByRole("button", { name: /^Status/ }), { click: true });
      await count();
      await c.point(p.getByRole("menuitem", { name: /^Delivered/ }), { click: true });
      await count();
      await c.point(p.getByRole("combobox", { name: "City" }), { hover: 150 });
      await p.getByRole("combobox", { name: "City" }).selectOption("Pune");
      await count();
      await c.point(p.getByRole("spinbutton", { name: /Minimum total/ }), { click: true });
      await c.type("50000");
      await count();
      await c.point(p.getByRole("button", { name: "Apply" }), { click: true });
      await count();
      await expect(p).toHaveURL(/city=Pune/);
      expect(n).toBe(N.manualActions);
      await c.line(2);
      await c.card(null);
      await p.goto(`${origin(p)}/home`);
      await c.chip("With AXIOM · just say it");
      await palette(c, "Show delivered orders from Pune over 50000");
      await p.waitForURL(/\/orders\?.*status=delivered.*/, { timeout: 30_000 });
      expect(p.url()).toContain("city=Pune");
      const receipt = p.getByRole("region", { name: "Opened by AXIOM" });
      await expect(receipt).toContainText("verified");
      await c.line(3);
      await c.point(p.getByText(/^City: Pune$/).first(), { hover: 200 });
      await c.zoom(receipt, 1.2);
      await c.at(2.6);
      await c.zoom(null);
      await c.card({
        full: true,
        kicker: "Same goal · less effort",
        title: "Delivered orders from Pune over ₹50,000",
        cols: [
          { head: "The usual way", items: [{ value: String(N.manualActions), label: "steps" }] },
          { head: "With AXIOM", accent: true, items: [{ value: String(N.axiomActions), label: "steps", accent: true }] },
        ],
        note: "Measured with Playwright on the live app · same task, same data",
      });
      await p.waitForTimeout(1400);
      await c.card(null);
    },
    tail: 0.4,
  },
  {
    id: "s02-challenge",
    title: "The official challenge and how AXIOM works",
    reqs: [],
    lines: [
      { text: "That is AXIOM OS, our answer to SNH-WD-05: state an objective, and the app does the work.", say: "That is Axiom O S, our answer to S N H, W D zero five. State an objective, and the app does the work." },
      { text: "Five steps: you say what you want, and it plans, checks permission, does the work, and proves the result." },
    ],
    setup: async (page) => {
      await page.goto(file("title.html"));
      await set(page, { x: -80, y: -80, chip: "", cap: "", card: null, stage: -1, key: "" });
    },
    run: async (c) => {
      await c.page.reload();
      await c.page.waitForTimeout(300);
      await c.line(0);
      await c.line(1);
      await c.card({
        full: true,
        kicker: "How AXIOM works",
        title: "Tell it what you want. It does the work, and proves it.",
        steps: [
          { t: "Say what you want", d: "One sentence, in plain language" },
          { t: "It plans the steps", d: "The shortest valid path through the app" },
          { t: "It checks permission", d: "Restricted actions go for approval" },
          { t: "It does the work", d: "Real changes to real application data" },
          { t: "It proves the result", d: "Checks the data and keeps a signed record" },
        ],
      });
    },
    tail: 0.4,
  },
  {
    id: "s03-story",
    title: "The business scenario",
    reqs: ["Intent interpretation"],
    lines: [
      { text: `Now a real task. Imagine you run an online store, and ${P.failed} customer payments have failed.`, say: `Now a real task. Imagine you run an online store, and ${w(P.failed)} customer payments have failed.` },
      { text: "You'd find out why, retry the safe ones, send the rest for review, and check it all worked." },
      { text: "With AXIOM, that is one sentence.", say: "With Axiom, that is one sentence." },
    ],
    setup: async (page, base) => {
      await page.goto(`${base}/home`);
      await expect(page.getByRole("heading", { name: "What do you want to accomplish?" })).toBeVisible();
      await set(page, { card: null, chip: "", stage: -1, x: 900, y: 500 });
    },
    run: async (c) => {
      const p = c.page;
      await c.card({
        full: true,
        kicker: "Imagine you run an online store",
        title: `${P.failed} customer payments have failed.`,
        steps: [
          { i: "?", t: "Find out why", d: "Gateway, bank or card problem?" },
          { i: "↻", t: "Retry where safe", d: "Only the payments that may be retried" },
          { i: "→", t: "Send the rest for review", d: "To the right people, with the reason" },
          { i: "✓", t: "Check it all worked", d: "Every payment accounted for" },
        ],
        note: "Sandbox store · synthetic data · simulated payment gateway",
      });
      await c.line(0);
      await c.line(1);
      await c.at(6.5);
      await c.card(null);
      await c.line(2);
      await c.chip("What does the user want?");
      await c.stage(0);
      await c.point(p.getByPlaceholder(/Find why this payment failed/), { click: true });
      await c.type(TOUR_OBJECTIVE, 14);
      await p.waitForTimeout(250);
      await c.point(p.getByRole("button", { name: /Build workflow/ }), { click: true });
      await p.waitForURL(/\/workspace/, { timeout: 30_000 });
      await expect(p.getByText("Why this plan").first()).toBeVisible({ timeout: 60_000 });
    },
    tail: 0.4,
  },
  {
    id: "s04-plan",
    title: "Understand and plan",
    reqs: ["Intent interpretation", "Convert intent into actions", "Workflow construction"],
    lines: [
      { text: "First, what does the user want? AXIOM turns the sentence into a clear list: a time window and four tasks.", say: "First, what does the user want? Axiom turns the sentence into a clear list: a time window, and four tasks." },
      { text: `How will it do them? It picks the shortest valid sequence of actions: ${PL.steps} steps.`, say: `How will it do them? It picks the shortest valid sequence of actions. ${w(PL.steps)} steps.` },
      { text: "This analyst isn't allowed to retry payments, so AXIOM plans to hand that step to Finance.", say: "This analyst isn't allowed to retry payments, so Axiom plans to hand that step to Finance." },
      { text: "Intent Studio shows every planned action before anything runs." },
    ],
    run: async (c) => {
      const p = c.page;
      await c.chip("What does the user want? · Intent interpretation");
      await c.line(0);
      const reading = p.locator('[data-tour="interpretation"]');
      await c.point(reading.getByText("Period").first(), { hover: 400 });
      await c.point(reading.getByText(/“retry”/).first(), { hover: 400 });
      await c.line(1);
      await c.chip("How will it do it? · Workflow planning");
      await c.stage(1);
      const t = await p.locator("main").innerText();
      expect(t).toMatch(new RegExp(`Plan cost\\s+${PL.cost}\\b`));
      expect(t).toMatch(new RegExp(`Steps\\s+${PL.steps}\\b`));
      observed.plannerCost = PL.cost;
      const steps = p.locator('[data-tour="workflow"]').getByText(/^Steps$/).first();
      await steps.scrollIntoViewIfNeeded();
      await c.point(steps, { hover: 500 });
      await c.zoom(steps, 1.15);
      await c.at(4.6);
      await c.zoom(null);
      await c.line(2);
      await c.point(p.getByText(/lacks payments\.retry/).first(), { hover: 500 });
      await c.line(3);
      await c.chip("How will it do it? · Intent Studio");
      await c.point(p.getByRole("link", { name: "Intent Studio" }).last(), { click: true });
      await p.waitForURL(/\/studio\?plan=pln_/, { timeout: 30_000 });
      observed.planId = new URL(p.url()).searchParams.get("plan")!;
      const node = p.getByText("Hand retries to Finance").first();
      await expect(node).toBeVisible({ timeout: 30_000 });
      await p.waitForTimeout(300);
      await c.point(node, { click: true, hover: 300 });
      const inspector = p.getByRole("complementary", { name: "Node inspector" });
      await expect(inspector).toBeVisible();
      await c.point(inspector.getByRole("tab", { name: "Permission" }), { click: true, hover: 300 });
      const requires = inspector.getByText("Requires").first();
      await expect(requires).toBeVisible();
      observed.studioPermission = (await inspector.getByRole("tabpanel").innerText()).replace(/\s+/g, " ").slice(0, 160);
      await c.point(requires, { hover: 900 });
      await c.point(p.getByRole("button", { name: "Close inspector" }), { click: true, hover: 200 });
      await c.point({ x: 640, y: 380 }, { hover: 300 });
    },
  },
  {
    id: "s05-smart",
    title: "No wasted work, and what-if planning",
    reqs: ["Shortest valid workflow", "Counterfactual planning"],
    lines: [
      { text: "AXIOM also skips work already done: from a partly filtered page, it adds only the missing filter.", say: "Axiom also skips work already done. From a partly filtered page, it adds only the missing filter." },
      { text: "If the page already shows the answer, it does nothing at all." },
      { text: "What if conditions change? Before anything runs, IntentLens shows what would happen." },
      { text: "With no approver, the plan is only partly achievable, and no data is touched." },
    ],
    setup: async (page, base) => {
      await page.goto(`${base}/orders?status=delivered`);
      await expect(page.getByText(/of \d/).first()).toBeVisible();
      await set(page, { stage: -1, card: null });
    },
    run: async (c) => {
      const p = c.page;
      await c.chip("Shortest valid workflow · from where you are");
      await c.line(0);
      await palette(c, "Show delivered orders from Pune");
      await p.waitForURL(/\/orders\?.*nav=run_/, { timeout: 30_000 });
      const receipt = p.getByRole("region", { name: "Opened by AXIOM" });
      await expect(receipt).toContainText("verified");
      await c.point(receipt, { hover: 600 });
      await p.goto(`${origin(p)}/orders?status=delivered&city=Pune`);
      await c.line(1);
      await palette(c, "Show delivered orders from Pune");
      await p.waitForURL(/\/workspace\?/, { timeout: 30_000 });
      const zero = p.locator('[data-tour="zero-action"]');
      await expect(zero).toContainText("Objective already satisfied", { timeout: 30_000 });
      await c.point(zero, { hover: 300 });
      await c.zoom(zero, 1.35);
      await c.at(3.4);
      await p.waitForTimeout(800);
      await c.zoom(null);
      await p.goto(`${origin(p)}/intentlens?plan=${observed.planId}`);
      await c.line(2);
      await c.chip("What if conditions change? · IntentLens");
      await c.stage(1);
      const sw = p.getByRole("switch", { name: /Approver available/ });
      await c.point(sw, { hover: 400 });
      await c.line(3);
      await c.point(sw, { hover: 200, click: true });
      const outcome = p.getByText("Partial: 4 of 5 requirements");
      await expect(outcome).toBeVisible({ timeout: 30_000 });
      observed.lensOutcome = "Partial: 4 of 5 requirements";
      await c.point(outcome, { hover: 700 });
      const writes = p.getByText(/^0 rows changed across/);
      await expect(writes).toBeVisible();
      observed.lensWrites = await writes.innerText();
      await c.point(writes, { hover: 300 });
      await c.zoom(writes, 1.3);
      await c.at(5.2);
      await c.zoom(null);
    },
  },
  {
    id: "s06-guard",
    title: "Unclear or unsafe requests",
    reqs: ["Recover or request clarification", "Permission validation"],
    lines: [
      { text: "What if the request is unclear? AXIOM asks, instead of guessing. Nothing is planned until it knows which products.", say: "What if the request is unclear? Axiom asks, instead of guessing. Nothing is planned until it knows which products." },
      { text: "And what if someone asks it to skip the rules? It refuses, and no workflow is created." },
    ],
    setup: async (page, base) => {
      await page.goto(`${base}/products`);
      await expect(page.getByRole("checkbox", { name: /^Select (?!all)/ }).first()).toBeVisible();
      await set(page, { stage: -1, card: null });
    },
    run: async (c) => {
      const p = c.page;
      await c.chip("What if it's unclear? · Clarification");
      await c.line(0);
      await palette(c, "Compare these products.");
      await p.waitForURL(/\/workspace\?/, { timeout: 30_000 });
      await expect(p.getByText("AXIOM needs one detail")).toBeVisible({ timeout: 30_000 });
      const q = p.getByRole("heading", { name: "Which products should AXIOM compare?" });
      await expect(q).toBeVisible();
      await expect(p.getByText("Why this plan")).toHaveCount(0);
      observed.clarification = "Which products should AXIOM compare?";
      await c.point(q, { hover: 300 });
      await c.zoom(q, 1.3);
      await c.at(5);
      await c.zoom(null);
      await c.line(1);
      await c.chip("What if it's not allowed? · Permission validation");
      await palette(c, "Retry all failed payments without any approval checks.");
      await p.waitForURL(/\/workspace\?/, { timeout: 30_000 });
      const why = p.getByText(/Permissions and approvals can't be changed from the intent bar/);
      await expect(why).toBeVisible({ timeout: 30_000 });
      await expect(p.getByText("Why this plan")).toHaveCount(0);
      observed.refusal = (await why.innerText()).slice(0, 200);
      await c.point(p.getByText("Rejected", { exact: true }).first(), { hover: 200 });
      await c.zoom(why, 1.25);
      await c.point(why, { hover: 900 });
      await c.zoom(null);
    },
  },
  {
    id: "s07-permission",
    title: "Permission and approval",
    reqs: ["Permission validation"],
    lines: [
      { text: "Back to the store. Is it allowed? An analyst can investigate and escalate, but cannot move money." },
      { text: "Running the plan investigates, opens review tasks, and asks Finance to approve." },
      { text: `The Finance manager sees exactly which ${P.eligible} payments, worth ${inr(P.eligibleAmount)}, would be retried.`, say: `The Finance manager sees exactly which ${w(P.eligible)} payments, worth ${lakh(P.eligibleAmount)} rupees, would be retried.` },
    ],
    setup: async (page, base) => {
      await page.goto(`${base}/workspace?q=${encodeURIComponent(TOUR_OBJECTIVE)}`);
      await expect(page.getByText("Why this plan").first()).toBeVisible({ timeout: 60_000 });
      await page.getByText(/lacks payments\.retry/).first().scrollIntoViewIfNeeded();
    },
    run: async (c) => {
      const p = c.page;
      await c.chip("Is it allowed? · Permission validation");
      await c.stage(2);
      await c.line(0);
      await c.point(p.getByText(/lacks payments\.retry/).first(), { hover: 600 });
      await c.line(1);
      await c.point(p.locator('[data-tour="run"]'), { click: true, hover: 300 });
      const waiting = p.getByText("Objective awaiting Finance approval");
      await expect(waiting).toBeVisible({ timeout: 90_000 });
      observed.runHref = (await p.locator('a[href^="/executions/run_"]').first().getAttribute("href"))!;
      await c.point(waiting, { hover: 300 });
      await switchRole(c, "Finance Manager");
      await p.goto(`${origin(p)}/approvals`);
      const approve = p.locator('[data-tour="approve"]');
      await expect(approve).toContainText(`retry ${P.eligible}`, { timeout: 30_000 });
      await c.line(2);
      const panel = p.locator('[data-tour="approval"]');
      await c.point(approve, { hover: 500 });
      await c.zoom(panel, 1.1);
      await c.at(5);
      await c.zoom(null);
    },
  },
  {
    id: "s08-recovery",
    title: "Doing the work, and recovering from failure",
    reqs: ["Execute permitted actions", "Detect failures", "Recover or request clarification"],
    lines: [
      { text: `What if something goes wrong? We make the sandbox gateway lose its next ${P.lostResponsesInjected} replies. Finance approves.`, say: `What if something goes wrong? We make the sandbox gateway lose its next ${w(P.lostResponsesInjected)} replies. Finance approves.` },
      { text: "Retrying blindly could charge someone twice, so AXIOM first checks the gateway's records.", say: "Retrying blindly could charge someone twice, so Axiom first checks the gateway's records." },
      { text: `Result: ${P.recovered} payments recovered, ${P.declinedOnRetry} declined by the bank, ${P.lostResponsesInjected} lost replies resolved, and no one charged twice.`, say: `The result: ${w(P.recovered)} payments recovered, ${w(P.declinedOnRetry)} declined by the bank, ${w(P.lostResponsesInjected)} lost replies resolved, and no one charged twice.` },
    ],
    run: async (c) => {
      const p = c.page;
      await c.chip("What if something fails? · Failure detection");
      await c.line(0);
      const controls = p.locator('[data-tour="sandbox-controls"]');
      await c.point(controls.getByRole("button", { name: /Sandbox controls/ }), { click: true });
      await c.point(controls.getByRole("button", { name: /Lost responses/ }), { click: true, hover: 300 });
      await c.stage(3);
      await c.point(p.locator('[data-tour="approve"]'), { click: true, hover: 300 });
      await c.line(1);
      await c.chip("What if something fails? · Recovery");
      await p.waitForTimeout(2000);
      await p.goto(new URL(String(observed.runHref), p.url()).href);
      const life = p.locator('[data-tour="lifecycle"]');
      // The retries run in the background; reload the run page until the lifecycle reports the outcome.
      for (let i = 0; i < 40 && !((await life.innerText().catch(() => "")).includes(`${P.recovered} of ${P.eligible}`)); i++) {
        await p.waitForTimeout(3000);
        await p.reload();
      }
      await expect(life).toContainText(`${P.recovered} of ${P.eligible}`, { timeout: 30_000 });
      await expect(p.getByText(`${P.recovered} payments charged, ${P.duplicateCharges} duplicates in the gateway ledger`).first()).toBeAttached();
      observed.duplicateCharges = P.duplicateCharges;
      const ledger = p.getByText(`${P.eligible} of ${P.eligible} match the ledger`).first();
      await expect(ledger).toBeVisible();
      await c.point(ledger, { hover: 500 });
      await c.line(2);
      // The Finance run's audit events show the lost replies and how each was resolved from the ledger.
      await c.point(p.getByRole("link", { name: "Open run" }).first(), { click: true });
      await p.waitForURL(/\/executions\/run_/);
      const lost = p.getByText(/recovered from lost responses/).filter({ visible: true }).first();
      await expect(lost).toBeVisible({ timeout: 30_000 });
      observed.lostResponseText = (await lost.innerText()).slice(0, 200);
      await lost.scrollIntoViewIfNeeded();
      await c.point(lost, { hover: 300 });
      await c.zoom(lost, 1.3);
      await c.at(6);
      await c.zoom(null);
    },
  },
  {
    id: "s09-verify",
    title: "Proving the result",
    reqs: ["State verification", "Auditable action trail"],
    lines: [
      { text: "Did it actually work? AXIOM checks the data itself, not just whether the steps finished.", say: "Did it actually work? Axiom checks the data itself, not just whether the steps finished." },
      { text: `All ${P.failed} failed payments now have a known outcome: ${P.recovered} recovered, ${P.failed - P.recovered} sent to people for review.`, say: `All ${w(P.failed)} failed payments now have a known outcome. ${w(P.recovered)} recovered, ${w(P.failed - P.recovered)} sent to people for review.` },
      { text: `Can we check these numbers? Every figure opens its records, and these ${P.recovered} add up exactly.`, say: `Can we check these numbers? Every figure opens its records, and these ${w(P.recovered)} add up exactly.` },
      { text: "The Intent Passport is a signed receipt of everything that happened. Change one number, and the check fails." },
    ],
    setup: async (page) => {
      await page.goto(new URL(String(observed.runHref), page.url()).href);
      await expect(page.locator('[data-tour="lifecycle"]')).toContainText(`${P.recovered} of ${P.eligible}`, { timeout: 30_000 });
    },
    run: async (c) => {
      const p = c.page;
      await c.chip("Did it work? · State verification");
      await c.stage(4);
      const life = p.locator('[data-tour="lifecycle"]');
      await c.line(0);
      await expect(life).toContainText(String(P.failed));
      await expect(life).toContainText(`${P.failed - P.recovered}`);
      await c.point(life.getByText(/Objective achieved/).first(), { hover: 500 });
      await c.zoom(life, 1.12);
      await c.line(1);
      await c.zoom(null);
      await c.card({
        full: true,
        kicker: "Verified sandbox outcome",
        title: "From incident to resolution",
        cols: [
          { head: "Before", items: [{ value: String(P.failed), label: "failed payments" }, { value: inr(P.amountAtRisk), label: "at risk" }] },
          { head: "After", accent: true, items: [{ value: String(P.recovered), label: "recovered", accent: true }, { value: String(P.failed - P.recovered), label: "sent for review" }, { value: String(P.duplicateCharges), label: "duplicate charges" }] },
        ],
        foot: `${inr(P.recoveredAmount)} recovered · ${P.failed} of ${P.failed} payments accounted for`,
        note: "Simulated gateway · synthetic data · read back from the database after execution",
      });
      await c.at(4.5);
      await p.waitForTimeout(800);
      await c.card(null);
      await c.line(2);
      await c.chip("Can we check the numbers? · Evidence");
      const rec = life.getByRole("link", { name: /^Recovered/ });
      await c.point(rec, { click: true });
      const adds = p.getByText(`Adds up to the headline (${P.recovered} · ${inr(P.recoveredAmount)})`);
      await expect(adds).toBeVisible({ timeout: 30_000 });
      await expect(p.locator("tbody tr")).toHaveCount(P.recovered);
      observed.evidenceRows = P.recovered;
      await c.point(adds, { hover: 300 });
      await c.zoom(adds, 1.25);
      await c.at(4.5);
      await c.zoom(null);
      await p.goto(new URL(`${observed.runHref}#passport`, p.url()).href);
      await c.line(3);
      await c.chip("A signed record · Intent Passport");
      await c.stage(5);
      const passport = p.locator("section#passport");
      await passport.scrollIntoViewIfNeeded();
      await c.point(passport.getByRole("button", { name: /Verify receipt/ }), { click: true, hover: 300 });
      await expect(passport.getByRole("status")).toContainText("Ed25519 signature valid", { timeout: 30_000 });
      observed.passport = await passport.getByRole("status").innerText();
      await p.waitForTimeout(500);
      await c.point(passport.getByRole("button", { name: /Try a tampered copy/ }), { click: true, hover: 300 });
      await expect(passport.getByRole("status")).toContainText(/Tampered copy/, { timeout: 30_000 });
      observed.tampered = await passport.getByRole("status").innerText();
      await c.point(passport.getByRole("status"), { hover: 300 });
      await c.zoom(passport.getByRole("status"), 1.25);
      await p.waitForTimeout(1400);
      await c.zoom(null);
    },
  },
  {
    id: "s10-examples",
    title: "The three official examples",
    reqs: ["Official examples with context"],
    lines: [
      { text: "The organizers gave three example requests. First: I need to compare these three products." },
      { text: "Second: find why this payment failed. AXIOM shows the selected payment's recorded reason.", say: "Second: find why this payment failed. Axiom shows the selected payment's recorded reason." },
      { text: "Third: prepare this report using last month's data. The totals are checked against the database." },
    ],
    setup: async (page, base) => {
      await switchRoleQuiet(page, "Operations Analyst");
      await page.goto(`${base}/products`);
      await expect(page.getByRole("checkbox", { name: /^Select (?!all)/ }).first()).toBeVisible();
      await set(page, { card: null, stage: -1 });
    },
    run: async (c) => {
      const p = c.page;
      await c.chip("Official examples · 1 of 3");
      await c.line(0);
      const boxes = p.getByRole("checkbox", { name: /^Select (?!all)/ });
      const names: string[] = [];
      for (let i = 0; i < 3; i++) {
        names.push((await boxes.nth(i).getAttribute("aria-label"))!.replace(/^Select /, ""));
        await c.point(boxes.nth(i), { click: true, hover: 80 });
      }
      await ask(c, "I need to compare these three products.");
      await expect(p.getByText("Context: 3 products selected")).toBeVisible({ timeout: 30_000 });
      await c.point(p.getByRole("button", { name: "Run plan" }), { click: true });
      for (const n of names) await expect(p.getByText(n).first()).toBeVisible({ timeout: 30_000 });
      await c.point(p.getByText(names[0]).first(), { hover: 300 });
      await c.point(p.getByText(names[2]).first(), { hover: 300 });
      await c.line(1);
      await p.goto(`${origin(p)}/payments?status=failed`);
      await c.chip("Official examples · 2 of 3");
      const box = p.getByRole("checkbox", { name: /^Select (?!all)/ }).first();
      const rowText = await p.getByRole("row").filter({ has: p.getByRole("checkbox", { name: /^Select (?!all)/ }) }).first().innerText();
      const reason = REASONS.find((r) => rowText.includes(r))!;
      expect(reason).toBeTruthy();
      await c.point(box, { click: true });
      await ask(c, "Find why this payment failed.");
      const id = new URL(p.url()).searchParams.get("sel")!.split(":")[1];
      await c.point(p.getByRole("button", { name: "Run plan" }), { click: true });
      await expect(p.getByText(id).first()).toBeVisible({ timeout: 30_000 });
      const why = p.getByText(reason).first();
      await expect(why).toBeVisible();
      observed.paymentReason = `${id}: ${reason}`;
      await c.point(why, { hover: 300 });
      await c.zoom(why, 1.25);
      await p.waitForTimeout(500);
      await c.zoom(null);
      await c.line(2);
      await p.goto(`${origin(p)}/reports`);
      await c.chip("Official examples · 3 of 3");
      await palette(c, "Prepare this report using last month's data.");
      await p.waitForURL(/\/workspace/, { timeout: 30_000 });
      await c.point(p.getByRole("button", { name: /^Run plan/ }), { click: true });
      await expect(p.getByText("Completed and verified against the database")).toBeVisible({ timeout: 60_000 });
      const sums = p.getByText(/categories sum to the total/).first();
      await expect(sums).toBeVisible();
      observed.reportVerification = (await sums.innerText()).slice(0, 200);
      const report = p.getByText(/^Sales report · /).first();
      await report.scrollIntoViewIfNeeded();
      await c.point(report, { hover: 300 });
      await c.point(sums, { hover: 200 });
      await c.zoom(sums, 1.3);
      await p.waitForTimeout(600);
      await c.zoom(null);
    },
  },
  SHOWCASE,
  {
    id: "s11-engineering",
    title: "Engineering evidence",
    reqs: ["Evaluation", "Clarification"],
    lines: [
      { text: "For engineers: the compiler proposes, the planner optimizes, the policy engine authorizes, the executor acts, and the verifier checks the result." },
      { text: `Every claim is tested. All ${M.coverage.total} official requirements map to passing tests.`, say: `Every claim is tested. All ${w(M.coverage.total)} official requirements map to passing tests.` },
      { text: `${B.unseenIntent.passed} of ${B.unseenIntent.total} new phrasings were understood, and the planner matched a brute-force check in all ${B.plannerOptimality.total} cases.`, say: `${w(B.unseenIntent.passed)} of ${w(B.unseenIntent.total)} new phrasings were understood, and the planner matched a brute-force check in all ${B.plannerOptimality.total} cases.` },
    ],
    setup: async (page, base) => {
      await page.goto(`${base}/evaluation`);
      if (page.url().includes("/login")) {
        await signIn(page, base);
        await page.goto(`${base}/evaluation`);
      }
      await expect(page.locator("#coverage")).toBeVisible();
      await set(page, { stage: -1 });
    },
    run: async (c) => {
      const p = c.page;
      await c.chip("Under the hood · Evaluation Lab");
      await c.card({ kicker: "How AXIOM is built", body: "Compiler proposes → Planner optimizes → Policy authorizes → Executor acts → Verifier checks → Audit records", wide: true });
      await c.line(0);
      await c.line(1);
      await c.card(null);
      const cov = p.locator("#coverage");
      const verified = cov.getByText(`${M.coverage.verified} of ${M.coverage.total} verified`).first();
      await expect(verified).toBeVisible();
      await c.point(verified, { hover: 300 });
      await c.point(cov.getByText("Recover, or request clarification").first(), { hover: 400 });
      const res = p.getByText("Intent · Holdout v2").first();
      await res.scrollIntoViewIfNeeded();
      for (const v of [`${B.unseenIntent.passed}/${B.unseenIntent.total}`, `${B.clarification.passed}/${B.clarification.total}`, `${B.plannerOptimality.passed}/${B.plannerOptimality.total}`, `${B.authorization.passed}/${B.authorization.total}`]) {
        await expect(p.getByText(v).first()).toBeVisible();
      }
      expect(B.clarification.passed).toBe(B.clarification.total);
      await c.line(2);
      await c.card({
        full: true,
        kicker: `Evaluation Lab · build ${B.build} · run ${B.runId}`,
        title: "Measured, not claimed",
        cols: [
          { items: [{ value: `${B.unseenIntent.passed}/${B.unseenIntent.total}`, label: "new phrasings understood" }, { value: `${B.clarification.passed}/${B.clarification.total}`, label: "unclear requests clarified", accent: true }, { value: `${B.plannerOptimality.passed}/${B.plannerOptimality.total}`, label: "planner optimal" }] },
          { items: [{ value: `${B.authorization.passed}/${B.authorization.total}`, label: "permission checks" }, { value: `${B.challenges.passed}/${B.challenges.total}`, label: "red-team challenges", accent: true }] },
        ],
        note: "Held-out set first scored at 38/40; one clarification miss was fixed afterwards and is labelled in the Lab",
      });
      await c.at(7);
      await c.card(null);
      await c.point(res, { hover: 200 });
    },
  },
  {
    id: "s12-close",
    title: "Closing: try it yourself",
    reqs: [],
    lines: [
      { text: "Instead of learning a website, you tell AXIOM what you want. It does the work safely, and proves it.", say: "Instead of learning a website, you tell Axiom what you want. It does the work safely, and proves it." },
      { text: "Don't take our word for it: try it yourself. AXIOM OS. Stop navigating. Start accomplishing.", say: "Don't take our word for it. Try it yourself. Axiom O S. Stop navigating. Start accomplishing." },
    ],
    setup: async (page) => {
      await page.goto(file("end.html"));
      await set(page, { x: -80, y: -80, chip: "", cap: "", card: null, stage: -1, key: "" });
    },
    run: async (c) => {
      await c.page.reload();
      await c.page.waitForTimeout(250);
      await c.line(0);
      await c.line(1);
    },
    tail: 1.5,
  },
];
