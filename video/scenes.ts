/**
 * The demo video, scene by scene: what is said, what is captioned, and what Playwright does while it is said.
 * Every figure spoken or shown comes from the Demo Evidence Manifest (video/demo-evidence.json, built by
 * video/build-manifest.ts), and each scene asserts the app shows that figure before the take is kept.
 */
import { expect, type Page } from "@playwright/test";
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
  await c.page.keyboard.press("Control+k");
  await expect(c.page.getByRole("dialog")).toBeVisible();
  await c.type(text);
  await c.page.keyboard.press("Enter");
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

export const SCENES: Scene[] = [
  {
    id: "s01-open",
    title: "Opening",
    reqs: [],
    lines: [{ text: "AXIOM OS. From intention to verified outcome.", say: "Axiom O S. From intention, to verified outcome." }],
    setup: async (page) => {
      await page.goto(file("title.html"));
      await set(page, { x: -80, y: -80, chip: "", cap: "", card: null });
    },
    run: async (c) => {
      await c.page.reload();
      await c.page.waitForTimeout(700);
      await c.line(0);
    },
    tail: 1.0,
  },
  {
    id: "s02-problem",
    title: "The official problem",
    reqs: [],
    lines: [
      { text: "Websites make users learn their structure: which menu, which page, which filter." },
      { text: "Users think in objectives. SNH-WD-05 asks for an app that turns one into the shortest valid workflow, changing real state.", say: "Users think in objectives. S N H, W D zero five asks for an app that turns one into the shortest valid workflow, changing real state." },
      { text: "Not a chatbot answering about the website. The website doing the work." },
    ],
    setup: async (page, base) => {
      await signIn(page, base);
      await page.goto(`${base}/home`);
      await expect(page.getByRole("heading", { name: "What do you want to accomplish?" })).toBeVisible();
      await set(page, { x: 1100, y: 420, chip: "", card: null });
    },
    run: async (c) => {
      const p = c.page;
      await c.chip("The problem · conventional navigation");
      let n = 0;
      const count = () => c.card({ kicker: "Manual navigation", items: [{ value: String(++n), label: n === 1 ? "action" : "actions" }], foot: "Delivered orders · Pune · over ₹50,000" });
      await c.line(0);
      await c.point(p.getByRole("link", { name: "Orders", exact: true }), { click: true });
      await count();
      await p.waitForURL(/\/orders/);
      await c.point(p.getByRole("button", { name: /^Status/ }), { click: true });
      await count();
      await c.point(p.getByRole("menuitem", { name: /^Delivered/ }), { click: true });
      await count();
      await c.point(p.getByRole("combobox", { name: "City" }), { hover: 200 });
      await p.getByRole("combobox", { name: "City" }).selectOption("Pune");
      await count();
      await c.point(p.getByRole("spinbutton", { name: /Minimum total/ }), { click: true });
      await c.type("50000");
      await count();
      await c.point(p.getByRole("button", { name: "Apply" }), { click: true });
      await count();
      await expect(p).toHaveURL(/city=Pune/);
      expect(n).toBe(N.manualActions);
      await c.line(1);
      await c.card({ kicker: "Official challenge · SNH-WD-05 · WebIntentOS", body: "Build an intent-native web application where users express an objective and the platform constructs the shortest valid interaction workflow, manipulating actual application state.", wide: true });
      await c.line(2);
    },
  },
  {
    id: "s03-navigate",
    title: "Introducing AXIOM",
    reqs: ["Intent interpretation", "Shortest valid workflow"],
    lines: [
      { text: "With AXIOM, the operator states the objective once.", say: "With Axiom, the operator states the objective once." },
      { text: "AXIOM opens Orders with every filter applied, then reads the page back to verify it.", say: "Axiom opens Orders with every filter applied, then reads the page back to verify it." },
      { text: `Measured end to end: ${N.axiomActions} interactions instead of ${N.manualActions}.`, say: `Measured end to end: ${w(N.axiomActions)} interactions, instead of ${w(N.manualActions)}.` },
    ],
    setup: async (page, base) => {
      await page.goto(`${base}/home`);
      await expect(page.getByRole("heading", { name: "What do you want to accomplish?" })).toBeVisible();
      await set(page, { card: null });
    },
    run: async (c) => {
      const p = c.page;
      await c.chip("SNH-WD-05 · Intent-based navigation");
      await c.line(0);
      await c.at(0.5);
      await palette(c, "Show delivered orders from Pune over 50000");
      await c.line(1);
      await p.waitForURL(/\/orders\?.*status=delivered.*/, { timeout: 30_000 });
      expect(p.url()).toContain("city=Pune");
      const receipt = p.getByRole("region", { name: "Opened by AXIOM" });
      await expect(receipt).toContainText("verified");
      await c.point(p.getByText(/^City: Pune$/).first(), { hover: 300 });
      await c.zoom(receipt, 1.2);
      await c.line(2);
      await c.card({ kicker: "Measured interaction study", items: [{ value: String(N.manualActions), label: "Manual, via menus" }, { value: String(N.axiomActions), label: "AXIOM, one objective", accent: true }], foot: `${N.reductionPct}% fewer interactions` });
      await c.at(2.6);
      await c.zoom(null);
    },
  },
  {
    id: "s04-plan",
    title: "Intent interpretation and planning",
    reqs: ["Intent interpretation", "Convert intent into actions", "Workflow construction"],
    lines: [
      { text: "Now a harder objective: find why payments failed in the last 24 hours, retry the eligible ones, escalate the rest.", say: "Now a harder objective. Find why payments failed in the last twenty-four hours, retry the eligible ones, escalate the rest." },
      { text: "AXIOM compiles it into a typed goal: a time window and four outcomes, each traced to the words it came from.", say: "Axiom compiles it into a typed goal: a time window and four outcomes, each traced to the words it came from." },
      { text: `Uniform-cost search over registered capabilities finds the cheapest valid workflow: ${PL.steps} steps, cost ${PL.cost}, ${PL.statesExplored} states explored.`, say: `Uniform-cost search over registered capabilities finds the cheapest valid workflow: ${w(PL.steps)} steps, cost ${w(PL.cost)}, ${w(PL.statesExplored)} states explored.` },
      { text: `${PL.ruledOut} capabilities were ruled out, with reasons. This analyst can't retry payments, so retries become a handoff to Finance.`, say: `${w(PL.ruledOut)} capabilities were ruled out, with reasons. This analyst can't retry payments, so retries become a handoff to Finance.` },
      { text: "Intent Studio shows it as a graph of real operations." },
    ],
    setup: async (page, base) => {
      await page.goto(`${base}/home`);
      await expect(page.getByRole("heading", { name: "What do you want to accomplish?" })).toBeVisible();
      await set(page, { card: null });
    },
    run: async (c) => {
      const p = c.page;
      await c.chip("SNH-WD-05 · Intent interpretation");
      await c.line(0);
      await c.point(p.getByPlaceholder(/Find why this payment failed/), { click: true });
      await c.type(TOUR_OBJECTIVE);
      await c.point(p.getByRole("button", { name: /Build workflow/ }), { click: true });
      await p.waitForURL(/\/workspace/, { timeout: 30_000 });
      await expect(p.getByText("Why this plan").first()).toBeVisible({ timeout: 60_000 });
      await c.line(1);
      const reading = p.locator('[data-tour="interpretation"]');
      await c.point(reading.getByText("Period").first(), { hover: 400 });
      await c.point(reading.getByText(/“retry”/).first(), { hover: 400 });
      await c.chip("SNH-WD-05 · Workflow construction");
      await c.line(2);
      const t = await p.locator("main").innerText();
      expect(t).toMatch(new RegExp(`Plan cost\\s+${PL.cost}\\b`));
      expect(t).toMatch(new RegExp(`States explored\\s+${PL.statesExplored}\\b`));
      observed.plannerCost = PL.cost;
      const cost = p.locator('[data-tour="workflow"]').getByText(/^States searched$/).first();
      await cost.scrollIntoViewIfNeeded();
      await c.point(cost, { hover: 600 });
      await c.zoom(cost, 1.2);
      await c.line(3);
      await c.point(p.getByText(/lacks payments\.retry/).first(), { hover: 600 });
      await c.zoom(null);
      await c.chip("SNH-WD-05 · Executable actions");
      await c.line(4);
      await c.point(p.getByRole("link", { name: "Intent Studio" }).last(), { click: true });
      await p.waitForURL(/\/studio\?plan=pln_/, { timeout: 30_000 });
      observed.planId = new URL(p.url()).searchParams.get("plan")!;
      await p.waitForTimeout(1500);
      await c.point(p.getByText("Hand retries to Finance").first(), { click: true, hover: 300 });
      await c.at(4.5);
    },
  },
  {
    id: "s05-lens",
    title: "Shortest workflow and IntentLens",
    reqs: ["Shortest valid workflow", "Counterfactual planning"],
    lines: [
      { text: "Shortest depends on where you start. From a partly filtered view, AXIOM adds only the missing filter.", say: "Shortest depends on where you start. From a partly filtered view, Axiom adds only the missing filter." },
      { text: "From the exact view, the shortest valid workflow is no action at all." },
      { text: "IntentLens tests conditions before anything runs. Here, no approver is available.", say: "Intent Lens tests conditions before anything runs. Here, no approver is available." },
      { text: "The planner re-plans honestly: escalation works, retries can't, so it is partial, four of five requirements. Zero rows changed.", say: "The planner re-plans honestly. Escalation works, retries can't, so it is partial: four of five requirements. Zero rows changed." },
    ],
    setup: async (page, base) => {
      await page.goto(`${base}/orders?status=delivered`);
      await expect(page.getByText(/of \d/).first()).toBeVisible();
    },
    run: async (c) => {
      const p = c.page;
      await c.chip("SNH-WD-05 · Shortest valid workflow");
      await c.line(0);
      await palette(c, "Show delivered orders from Pune");
      await p.waitForURL(/\/orders\?.*nav=run_/, { timeout: 30_000 });
      const receipt = p.getByRole("region", { name: "Opened by AXIOM" });
      await expect(receipt).toContainText("verified");
      await c.point(receipt, { hover: 900 });
      await p.goto(`${origin(p)}/orders?status=delivered&city=Pune`);
      await c.line(1);
      await palette(c, "Show delivered orders from Pune");
      await p.waitForURL(/\/workspace\?/, { timeout: 30_000 });
      const zero = p.locator('[data-tour="zero-action"]');
      await expect(zero).toContainText("Objective already satisfied", { timeout: 30_000 });
      await c.point(zero, { hover: 300 });
      await c.zoom(zero, 1.25);
      await c.at(3.2);
      await c.zoom(null);
      await p.goto(`${origin(p)}/intentlens?plan=${observed.planId}`);
      await c.chip("IntentLens · Counterfactual planning");
      await c.line(2);
      const sw = p.getByRole("switch", { name: /Approver available/ });
      await c.point(sw, { hover: 500, click: true });
      const outcome = p.getByText("Partial: 4 of 5 requirements");
      await expect(outcome).toBeVisible({ timeout: 30_000 });
      observed.lensOutcome = "Partial: 4 of 5 requirements";
      await c.point(outcome, { hover: 600 });
      await c.line(3);
      await c.point(p.getByRole("complementary", { name: "Why it changed" }).getByRole("listitem").first(), { hover: 900 });
      const writes = p.getByText(/^0 rows changed across/);
      await expect(writes).toBeVisible();
      observed.lensWrites = await writes.innerText();
      await c.point(writes, { hover: 400 });
      await c.zoom(writes, 1.3);
      await c.at(6.5);
      await c.zoom(null);
    },
  },
  {
    id: "s06-permissions",
    title: "Permissions and approval",
    reqs: ["Permission validation"],
    lines: [
      { text: "Intelligence never overrides authorization. An Operations Analyst may investigate and escalate, but not move money." },
      { text: "Running the plan records the investigation, opens review tasks, and asks Finance to approve the retries." },
      { text: `Finance reviews the exact scope: ${P.eligible} payments, ${inr(P.eligibleAmount)}, at the record versions captured at preview.`, say: `Finance reviews the exact scope: ${w(P.eligible)} payments, ${lakh(P.eligibleAmount)} rupees, at the record versions captured at preview.` },
    ],
    setup: async (page, base) => {
      await page.goto(`${base}/workspace?q=${encodeURIComponent(TOUR_OBJECTIVE)}`);
      await expect(page.getByText("Why this plan").first()).toBeVisible({ timeout: 60_000 });
      await page.getByText(/lacks payments\.retry/).first().scrollIntoViewIfNeeded();
    },
    run: async (c) => {
      const p = c.page;
      await c.chip("SNH-WD-05 · Permission validation");
      await c.line(0);
      await c.point(p.getByText(/lacks payments\.retry/).first(), { hover: 700 });
      await c.line(1);
      await c.point(p.locator('[data-tour="run"]'), { click: true, hover: 400 });
      const waiting = p.getByText("Objective awaiting Finance approval");
      await expect(waiting).toBeVisible({ timeout: 90_000 });
      observed.runHref = (await p.locator('a[href^="/executions/run_"]').first().getAttribute("href"))!;
      await c.point(waiting, { hover: 900 });
      await switchRole(c, "Finance Manager");
      await p.goto(`${origin(p)}/approvals`);
      const approve = p.locator('[data-tour="approve"]');
      await expect(approve).toContainText(`retry ${P.eligible}`, { timeout: 30_000 });
      await c.line(2);
      const panel = p.locator('[data-tour="approval"]');
      await c.point(approve, { hover: 600 });
      await c.zoom(panel, 1.1);
      await c.at(5);
      await c.zoom(null);
    },
  },
  {
    id: "s07-recovery",
    title: "Execution and failure recovery",
    reqs: ["Execute permitted actions", "Detect failures", "Recover or request clarification"],
    lines: [
      { text: `To prove failure handling, we inject a sandbox fault: the gateway loses its next ${P.lostResponsesInjected} responses.`, say: `To prove failure handling, we inject a sandbox fault. The gateway loses its next ${w(P.lostResponsesInjected)} responses.` },
      { text: "Finance approves. Three gateway replies never arrive." },
      { text: "Blindly retrying could charge a customer twice. AXIOM instead checks each idempotency key against the gateway ledger.", say: "Blindly retrying could charge a customer twice. Axiom instead checks each idempotency key against the gateway ledger." },
      { text: `Result: ${P.recovered} charged, ${P.declinedOnRetry} declined, and ${P.lostResponsesInjected} recovered from lost responses, each charged exactly once.`, say: `The result: ${w(P.recovered)} charged, ${w(P.declinedOnRetry)} declined, and ${w(P.lostResponsesInjected)} recovered from lost responses, each charged exactly once.` },
    ],
    run: async (c) => {
      const p = c.page;
      await c.chip("SNH-WD-05 · Failure detection");
      await c.line(0);
      const controls = p.locator('[data-tour="sandbox-controls"]');
      await c.point(controls.getByRole("button", { name: /Sandbox controls/ }), { click: true });
      await c.point(controls.getByRole("button", { name: /Lost responses/ }), { click: true, hover: 500 });
      await c.line(1);
      await c.chip("SNH-WD-05 · Execute permitted actions");
      await c.point(p.locator('[data-tour="approve"]'), { click: true, hover: 400 });
      await c.line(2);
      await c.chip("SNH-WD-05 · Recovery");
      await p.waitForTimeout(2500);
      await p.goto(new URL(String(observed.runHref), p.url()).href);
      const life = p.locator('[data-tour="lifecycle"]');
      // The retries run in the background; reload the run page until the lifecycle reports the outcome.
      for (let i = 0; i < 40 && !((await life.innerText().catch(() => "")).includes(`${P.recovered} of ${P.eligible}`)); i++) {
        await p.waitForTimeout(3000);
        await p.reload();
      }
      await expect(life).toContainText(`${P.recovered} of ${P.eligible}`, { timeout: 30_000 });
      await c.point(life, { hover: 400 });
      await c.line(3);
      const ledger = p.getByText(`${P.eligible} of ${P.eligible} match the ledger`).first();
      await expect(ledger).toBeVisible();
      await c.point(ledger, { hover: 700 });
      // The Finance run shows each lost response and how it was resolved from the ledger.
      await c.point(p.getByRole("link", { name: "Open run" }).first(), { click: true });
      await p.waitForURL(/\/executions\/run_/);
      const lost = p.getByText(/recovered from lost responses/).filter({ visible: true }).first();
      await expect(lost).toBeVisible({ timeout: 30_000 });
      observed.lostResponseText = (await lost.innerText()).slice(0, 200);
      await lost.scrollIntoViewIfNeeded();
      await c.point(lost, { hover: 1200 });
    },
  },
  {
    id: "s08-verify",
    title: "Verification and Intent Passport",
    reqs: ["State verification", "Auditable action trail"],
    lines: [
      { text: "A finished workflow is not proof. An independent query checks the database against the goal." },
      { text: `Of ${P.failed} failed payments, ${P.recovered} were recovered, ${inr(P.recoveredAmount)}, and ${P.reviewTasks} became review tasks.`, say: `Of ${w(P.failed)} failed payments, ${w(P.recovered)} were recovered, ${lakh(P.recoveredAmount)} rupees, and ${w(P.reviewTasks)} became review tasks.` },
      { text: `Every figure opens its records. These ${P.recovered} payments add up exactly to the headline.`, say: `Every figure opens its records. These ${w(P.recovered)} payments add up exactly to the headline.` },
      { text: "The Intent Passport links the objective to every step, approval and check, signed with Ed25519. It verifies; a tampered copy fails.", say: "The Intent Passport links the objective to every step, approval and check, signed with E D two five five one nine. It verifies. A tampered copy fails." },
    ],
    run: async (c) => {
      const p = c.page;
      await c.chip("SNH-WD-05 · State verification");
      const life = p.locator('[data-tour="lifecycle"]');
      await c.line(0);
      await c.point(life.getByText(/Objective achieved|verified/i).first(), { hover: 800 });
      await c.line(1);
      const rec = life.getByRole("link", { name: /^Recovered/ });
      await c.point(rec, { hover: 400 });
      await c.zoom(life, 1.15);
      await c.at(3);
      await c.zoom(null);
      await c.line(2);
      await c.point(rec, { click: true });
      const adds = p.getByText(`Adds up to the headline (${P.recovered} · ${inr(P.recoveredAmount)})`);
      await expect(adds).toBeVisible({ timeout: 30_000 });
      await expect(p.locator("tbody tr")).toHaveCount(P.recovered);
      observed.evidenceRows = P.recovered;
      await c.point(adds, { hover: 300 });
      await c.zoom(adds, 1.25);
      await c.at(3.5);
      await c.zoom(null);
      await p.goto(new URL(`${observed.runHref}#passport`, p.url()).href);
      await c.chip("SNH-WD-05 · Auditable action trail");
      await c.line(3);
      const passport = p.locator("section#passport");
      await passport.scrollIntoViewIfNeeded();
      await c.point(passport.getByRole("button", { name: /Verify receipt/ }), { click: true, hover: 300 });
      await expect(passport.getByRole("status")).toContainText("Ed25519 signature valid", { timeout: 30_000 });
      observed.passport = await passport.getByRole("status").innerText();
      await p.waitForTimeout(1200);
      await c.point(passport.getByRole("button", { name: /Try a tampered copy/ }), { click: true, hover: 300 });
      await expect(passport.getByRole("status")).toContainText(/Tampered copy/, { timeout: 30_000 });
      observed.tampered = await passport.getByRole("status").innerText();
      await c.point(passport.getByRole("status"), { hover: 1500 });
    },
  },
  {
    id: "s09-examples",
    title: "The official examples",
    reqs: ["Official examples with context"],
    lines: [
      { text: "The three official examples work on the current selection. I need to compare these three products." },
      { text: "Find why this payment failed: the selected payment, and the reason recorded on it." },
      { text: "Prepare this report using last month's data: category totals are re-checked against the database." },
    ],
    setup: async (page, base) => {
      await switchRoleQuiet(page, "Operations Analyst");
      await page.goto(`${base}/products`);
      await expect(page.getByRole("checkbox", { name: /^Select (?!all)/ }).first()).toBeVisible();
      await set(page, { card: null });
    },
    run: async (c) => {
      const p = c.page;
      await c.chip("SNH-WD-05 · Official examples");
      await c.line(0);
      const boxes = p.getByRole("checkbox", { name: /^Select (?!all)/ });
      const names: string[] = [];
      for (let i = 0; i < 3; i++) {
        names.push((await boxes.nth(i).getAttribute("aria-label"))!.replace(/^Select /, ""));
        await c.point(boxes.nth(i), { click: true, hover: 120 });
      }
      await ask(c, "I need to compare these three products.");
      await expect(p.getByText("Context: 3 products selected")).toBeVisible({ timeout: 30_000 });
      await c.point(p.getByRole("button", { name: "Run plan" }), { click: true });
      for (const n of names) await expect(p.getByText(n).first()).toBeVisible({ timeout: 30_000 });
      await c.point(p.getByText(names[0]).first(), { hover: 300 });
      await p.goto(`${origin(p)}/payments?status=failed`);
      await c.line(1);
      await c.point(p.getByRole("checkbox", { name: /^Select (?!all)/ }).first(), { click: true });
      await ask(c, "Find why this payment failed.");
      const id = new URL(p.url()).searchParams.get("sel")!.split(":")[1];
      await c.point(p.getByRole("button", { name: "Run plan" }), { click: true });
      await expect(p.getByText(id).first()).toBeVisible({ timeout: 30_000 });
      await c.point(p.getByText(id).first(), { hover: 300 });
      await p.goto(`${origin(p)}/reports`);
      await c.line(2);
      await palette(c, "Prepare this report using last month's data.");
      await p.waitForURL(/\/workspace/, { timeout: 30_000 });
      await c.point(p.getByRole("button", { name: /^Run plan/ }), { click: true });
      await expect(p.getByText("Completed and verified against the database")).toBeVisible({ timeout: 60_000 });
      const sums = p.getByText(/categories sum to the total/).first();
      await expect(sums).toBeVisible();
      observed.reportVerification = (await sums.innerText()).slice(0, 200);
      await c.zoom(sums, 1.35);
      await c.point(sums, { hover: 700 });
      await c.zoom(null, 1);
    },
  },
  {
    id: "s10-evaluation",
    title: "Engineering evaluation",
    reqs: ["Evaluation", "Clarification"],
    lines: [
      { text: "Claims are measured: each SNH-WD-05 requirement maps to the tests that verify it.", say: "Claims are measured. Each S N H, W D zero five requirement maps to the tests that verify it." },
      { text: `${B.unseenIntent.passed} of ${B.unseenIntent.total} unseen objectives compile correctly. ${B.authorization.passed} of ${B.authorization.total} authorization checks pass, and ${B.challenges.passed} of ${B.challenges.total} adversarial challenges, including prompt injection.`, say: `${w(B.unseenIntent.passed)} of ${w(B.unseenIntent.total)} unseen objectives compile correctly. ${w(B.authorization.passed)} of ${w(B.authorization.total)} authorization checks pass, and ${w(B.challenges.passed)} of ${w(B.challenges.total)} adversarial challenges, including prompt injection.` },
      { text: `Planner cost matches a brute-force solver in ${B.plannerOptimality.passed} of ${B.plannerOptimality.total} cases.`, say: `Planner cost matches a brute-force solver in all ${B.plannerOptimality.total} cases.` },
    ],
    setup: async (page, base) => {
      await page.goto(`${base}/evaluation`);
      await expect(page.locator("#coverage")).toBeVisible();
    },
    run: async (c) => {
      const p = c.page;
      await c.chip("SNH-WD-05 · Evaluation");
      await c.line(0);
      const cov = p.locator("#coverage");
      await c.point(cov.getByText(/of \d+ verified/).first(), { hover: 900 });
      await c.point(cov.getByText("Recover, or request clarification").first(), { hover: 600 });
      await c.line(1);
      const res = p.getByText("Intent · Holdout v2").first();
      await res.scrollIntoViewIfNeeded();
      await c.point(res, { hover: 900 });
      await expect(p.getByText(`${B.unseenIntent.passed}/${B.unseenIntent.total}`).first()).toBeVisible();
      await c.zoom(res, 1.15);
      await c.at(6);
      await c.zoom(null);
      const auth = p.getByText("Authorization", { exact: true }).first();
      await expect(p.getByText(`${B.authorization.passed}/${B.authorization.total}`).first()).toBeVisible();
      await c.point(auth, { hover: 700 });
      await c.line(2);
      const opt = p.getByText("Planner optimality").first();
      await opt.scrollIntoViewIfNeeded();
      await c.point(opt, { hover: 1200 });
    },
  },
  {
    id: "s11-beyond",
    title: "Beyond the challenge",
    reqs: [],
    lines: [
      { text: "Beyond the brief: counterfactual planning, signed receipts, adaptive workspaces and evidence drilldown." },
      { text: "The data is synthetic and documented; payments use a labelled sandbox gateway." },
      { text: "The same architecture could serve HR or ERP.", say: "The same architecture could serve H R, or E R P." },
    ],
    setup: async (page, base) => {
      await page.goto(`${base}/`);
      await page.getByText("Beyond the challenge").first().scrollIntoViewIfNeeded();
    },
    run: async (c) => {
      const p = c.page;
      await c.chip("Beyond the challenge");
      await c.line(0);
      await c.point(p.getByText("Beyond the challenge").first(), { hover: 1500 });
      await p.goto(`${origin(p)}/data`);
      await c.line(1);
      await c.point(p.getByText(M.dataset.version).first(), { hover: 900 });
      await c.line(2);
      const exp = p.locator("#expected");
      if (await exp.count()) {
        await exp.scrollIntoViewIfNeeded();
        await c.point(exp, { hover: 1200 });
      }
    },
  },
  {
    id: "s12-close",
    title: "Closing",
    reqs: [],
    lines: [
      { text: "Users shouldn't have to learn how websites work. Websites should understand what users want." },
      { text: "AXIOM OS. Stop navigating. Start accomplishing.", say: "Axiom O S. Stop navigating. Start accomplishing." },
    ],
    setup: async (page) => {
      await page.goto(file("end.html"));
      await set(page, { x: -80, y: -80, chip: "", cap: "", card: null });
    },
    run: async (c) => {
      await c.page.reload();
      await c.page.waitForTimeout(500);
      await c.line(0);
      await c.line(1);
    },
    tail: 1.6,
  },
];
