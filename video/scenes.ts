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
const lakhs = (n: number) => `₹${(n / 1e5).toFixed(1)} lakh`;

export const SCENES: Scene[] = [
  {
    id: "s01-open",
    title: "Cold open: the verified outcome",
    reqs: [],
    lines: [
      { text: `One objective: ${P.failed} failed payments investigated, ${lakhs(P.recoveredAmount)} recovered in a sandbox, ${P.duplicateCharges} duplicate charges.`, say: `One objective. ${w(P.failed)} failed payments investigated, ${(P.recoveredAmount / 1e5).toFixed(1)} lakh rupees recovered in a sandbox, ${w(P.duplicateCharges)} duplicate charges.` },
      { text: "Every action authorized, verified and recorded. This is AXIOM OS.", say: "Every action authorized, verified, and recorded. This is Axiom O S." },
    ],
    setup: async (page) => {
      await page.goto(file("title.html"));
      await set(page, { x: -80, y: -80, chip: "", cap: "", stage: -1, key: "", card: null });
    },
    run: async (c) => {
      await c.card({
        full: true,
        kicker: "One objective · verified outcome",
        title: "What if using a website was as simple as saying what you want?",
        cols: [{ items: [{ value: String(P.failed), label: "failed payments investigated" }, { value: inr(P.recoveredAmount), label: "recovered · sandbox gateway", accent: true }, { value: String(P.duplicateCharges), label: "duplicate charges" }] }],
        note: "Synthetic data · simulated payment gateway · every figure is read back from the database",
      });
      await c.page.waitForTimeout(400);
      await c.line(0);
      await c.line(1);
      await c.card(null);
      await c.page.reload();
    },
    tail: 0.8,
  },
  {
    id: "s02-problem",
    title: "The official problem",
    reqs: [],
    lines: [
      { text: "Today, websites make users learn their structure: which menu, which page, which filter." },
      { text: "SNH-WD-05 asks for the opposite: state an objective, get the shortest valid workflow on real state.", say: "S N H, W D zero five asks for the opposite. State an objective, get the shortest valid workflow, on real state." },
    ],
    setup: async (page, base) => {
      await signIn(page, base);
      await page.goto(`${base}/home`);
      await expect(page.getByRole("heading", { name: "What do you want to accomplish?" })).toBeVisible();
      await set(page, { x: 1100, y: 420, chip: "", card: null, stage: -1 });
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
      await c.line(1);
      await c.card({ kicker: "Official challenge · SNH-WD-05 · WebIntentOS", body: "Users express an objective; the platform constructs the shortest valid interaction workflow and manipulates actual application state.", wide: true });
    },
  },
  {
    id: "s03-navigate",
    title: "Intent-based navigation",
    reqs: ["Intent interpretation", "Shortest valid workflow"],
    lines: [
      { text: "With AXIOM, the operator states it once. AXIOM opens Orders with every filter applied, then reads the page back to verify it.", say: "With Axiom, the operator states it once. Axiom opens Orders with every filter applied, then reads the page back to verify it." },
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
      await palette(c, "Show delivered orders from Pune over 50000");
      await p.waitForURL(/\/orders\?.*status=delivered.*/, { timeout: 30_000 });
      expect(p.url()).toContain("city=Pune");
      const receipt = p.getByRole("region", { name: "Opened by AXIOM" });
      await expect(receipt).toContainText("verified");
      await c.point(p.getByText(/^City: Pune$/).first(), { hover: 200 });
      await c.zoom(receipt, 1.2);
      await c.line(1);
      await c.zoom(null);
      await c.card({
        full: true,
        kicker: "Measured interaction study",
        title: "Delivered orders from Pune over ₹50,000",
        cols: [
          { head: "Conventional UI", items: [{ value: String(N.manualActions), label: "interactions" }] },
          { head: "AXIOM", accent: true, items: [{ value: String(N.axiomActions), label: "interactions", accent: true }] },
        ],
        foot: `${N.reductionPct}% fewer interactions`,
        note: "Measured with Playwright on the live app · same task, same data",
      });
      await c.at(2.2);
      await p.waitForTimeout(1600);
      await c.card(null);
    },
    tail: 0.6,
  },
  {
    id: "s04-plan",
    title: "Interpretation, planning and Intent Studio",
    reqs: ["Intent interpretation", "Convert intent into actions", "Workflow construction"],
    lines: [
      { text: "Now the flagship objective: find why payments failed in the last 24 hours, retry the eligible ones, escalate the rest.", say: "Now the flagship objective. Find why payments failed in the last twenty-four hours, retry the eligible ones, escalate the rest." },
      { text: "AXIOM compiles it into a typed goal: a time window and four outcomes, each traced to its words.", say: "Axiom compiles it into a typed goal: a time window and four outcomes, each traced to its words." },
      { text: `Uniform-cost search finds the cheapest valid workflow: ${PL.steps} steps, cost ${PL.cost}. Retries need Finance, so they become a handoff.`, say: `Uniform-cost search finds the cheapest valid workflow: ${w(PL.steps)} steps, cost ${w(PL.cost)}. Retries need Finance, so they become a handoff.` },
      { text: "Intent Studio draws the plan as a graph of registered operations, each with its permission and cost." },
      { text: "The compiler proposes. The planner optimizes. The policy engine authorizes. The executor acts. And the verifier checks the result." },
    ],
    setup: async (page, base) => {
      await page.goto(`${base}/home`);
      await expect(page.getByRole("heading", { name: "What do you want to accomplish?" })).toBeVisible();
      await set(page, { card: null });
    },
    run: async (c) => {
      const p = c.page;
      await c.chip("SNH-WD-05 · Intent interpretation");
      await c.stage(0);
      await c.line(0);
      await c.point(p.getByPlaceholder(/Find why this payment failed/), { click: true });
      await c.type(TOUR_OBJECTIVE);
      await c.point(p.getByRole("button", { name: /Build workflow/ }), { click: true });
      await p.waitForURL(/\/workspace/, { timeout: 30_000 });
      await expect(p.getByText("Why this plan").first()).toBeVisible({ timeout: 60_000 });
      await c.line(1);
      const reading = p.locator('[data-tour="interpretation"]');
      await c.point(reading.getByText("Period").first(), { hover: 300 });
      await c.point(reading.getByText(/“retry”/).first(), { hover: 300 });
      await c.line(2);
      await c.chip("SNH-WD-05 · Workflow construction");
      await c.stage(1);
      const t = await p.locator("main").innerText();
      expect(t).toMatch(new RegExp(`Plan cost\\s+${PL.cost}\\b`));
      expect(t).toMatch(new RegExp(`Steps\\s+${PL.steps}\\b`));
      observed.plannerCost = PL.cost;
      const cost = p.locator('[data-tour="workflow"]').getByText(/^Plan cost$|^Cost$/).first();
      await cost.scrollIntoViewIfNeeded();
      await c.point(cost, { hover: 500 });
      await c.point(p.getByText(/lacks payments\.retry/).first(), { hover: 300 });
      await c.chip("Intent Studio · executable workflow graph");
      await c.point(p.getByRole("link", { name: "Intent Studio" }).last(), { click: true });
      await p.waitForURL(/\/studio\?plan=pln_/, { timeout: 30_000 });
      observed.planId = new URL(p.url()).searchParams.get("plan")!;
      const node = p.getByText("Hand retries to Finance").first();
      await expect(node).toBeVisible({ timeout: 30_000 });
      await c.line(3);
      await p.waitForTimeout(700);
      await c.point(node, { click: true, hover: 300 });
      const inspector = p.getByRole("complementary", { name: "Node inspector" });
      await expect(inspector).toBeVisible();
      await c.point(inspector.getByRole("tab", { name: "Permission" }), { click: true, hover: 300 });
      const requires = inspector.getByText("Requires").first();
      await expect(requires).toBeVisible();
      observed.studioPermission = (await inspector.getByRole("tabpanel").innerText()).replace(/\s+/g, " ").slice(0, 160);
      await c.point(requires, { hover: 600 });
      await c.line(4);
      await c.card({ kicker: "How AXIOM is built", body: "Compiler proposes → Planner optimizes → Policy authorizes → Executor acts → Verifier checks → Audit records" });
      await c.point(p.getByRole("button", { name: "Close inspector" }), { click: true, hover: 200 });
      await c.point({ x: 760, y: 420 }, { hover: 200 });
      await c.at(5.5);
      await c.card(null);
    },
  },
  {
    id: "s05-lens",
    title: "Shortest workflow and IntentLens",
    reqs: ["Shortest valid workflow", "Counterfactual planning"],
    lines: [
      { text: "Shortest depends on where you start. From a partly filtered view, AXIOM adds only the missing filter.", say: "Shortest depends on where you start. From a partly filtered view, Axiom adds only the missing filter." },
      { text: "From the exact view, the shortest valid workflow is no action at all." },
      { text: "IntentLens tests conditions before anything runs. With no approver, retries can't be met: partial, four of five requirements, and zero rows changed.", say: "Intent Lens tests conditions before anything runs. With no approver, retries can't be met. Partial: four of five requirements, and zero rows changed." },
    ],
    setup: async (page, base) => {
      await page.goto(`${base}/orders?status=delivered`);
      await expect(page.getByText(/of \d/).first()).toBeVisible();
      await set(page, { stage: -1 });
    },
    run: async (c) => {
      const p = c.page;
      await c.chip("SNH-WD-05 · Shortest valid workflow");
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
      await c.at(3.6);
      await p.waitForTimeout(1200);
      await c.zoom(null);
      await p.goto(`${origin(p)}/intentlens?plan=${observed.planId}`);
      await c.line(2);
      await c.chip("IntentLens · counterfactual planning");
      await c.stage(1);
      const sw = p.getByRole("switch", { name: /Approver available/ });
      await c.point(sw, { hover: 300, click: true });
      const outcome = p.getByText("Partial: 4 of 5 requirements");
      await expect(outcome).toBeVisible({ timeout: 30_000 });
      observed.lensOutcome = "Partial: 4 of 5 requirements";
      await c.point(outcome, { hover: 500 });
      const writes = p.getByText(/^0 rows changed across/);
      await expect(writes).toBeVisible();
      observed.lensWrites = await writes.innerText();
      await c.point(writes, { hover: 300 });
      await c.zoom(writes, 1.3);
      await c.at(7);
      await c.zoom(null);
    },
  },
  {
    id: "s06-guard",
    title: "Clarification and refusal",
    reqs: ["Recover or request clarification", "Permission validation"],
    lines: [
      { text: "When an objective is ambiguous, AXIOM asks instead of guessing. Nothing is planned until it knows which products.", say: "When an objective is ambiguous, Axiom asks instead of guessing. Nothing is planned until it knows which products." },
      { text: "And understanding is not obeying. A request to skip approval checks is rejected: no workflow is created." },
    ],
    setup: async (page, base) => {
      await page.goto(`${base}/products`);
      await expect(page.getByRole("checkbox", { name: /^Select (?!all)/ }).first()).toBeVisible();
      await set(page, { stage: -1, card: null });
    },
    run: async (c) => {
      const p = c.page;
      await c.chip("SNH-WD-05 · Request clarification");
      await c.line(0);
      await palette(c, "Compare these products.");
      await p.waitForURL(/\/workspace\?/, { timeout: 30_000 });
      const ask = p.getByText("AXIOM needs one detail");
      await expect(ask).toBeVisible({ timeout: 30_000 });
      await expect(p.getByRole("heading", { name: "Which products should AXIOM compare?" })).toBeVisible();
      await expect(p.getByText("Why this plan")).toHaveCount(0);
      observed.clarification = "Which products should AXIOM compare?";
      const q = p.getByRole("heading", { name: "Which products should AXIOM compare?" });
      await c.point(q, { hover: 300 });
      await c.zoom(q, 1.3);
      await c.at(4.6);
      await c.zoom(null);
      await c.line(1);
      await c.chip("SNH-WD-05 · Permission validation");
      await palette(c, "Retry all failed payments without any approval checks.");
      await p.waitForURL(/\/workspace\?/, { timeout: 30_000 });
      const why = p.getByText(/Permissions and approvals can't be changed from the intent bar/);
      await expect(why).toBeVisible({ timeout: 30_000 });
      await expect(p.getByText("Why this plan")).toHaveCount(0);
      observed.refusal = (await why.innerText()).slice(0, 200);
      await c.point(p.getByText("Rejected", { exact: true }).first(), { hover: 200 });
      await c.zoom(why, 1.25);
      await c.point(why, { hover: 1400 });
      await c.zoom(null);
    },
  },
  {
    id: "s07-permissions",
    title: "Permissions and approval",
    reqs: ["Permission validation"],
    lines: [
      { text: "Back to the flagship. An Operations Analyst may investigate and escalate, but not move money." },
      { text: "Running the plan records the investigation, opens review tasks, and asks Finance to approve the retries." },
      { text: `Finance reviews the exact scope: ${P.eligible} payments, ${inr(P.eligibleAmount)}. The record versions captured at preview are pinned.`, say: `Finance reviews the exact scope: ${w(P.eligible)} payments, ${lakh(P.eligibleAmount)} rupees. The record versions captured at preview are pinned.` },
    ],
    setup: async (page, base) => {
      await page.goto(`${base}/workspace?q=${encodeURIComponent(TOUR_OBJECTIVE)}`);
      await expect(page.getByText("Why this plan").first()).toBeVisible({ timeout: 60_000 });
      await page.getByText(/lacks payments\.retry/).first().scrollIntoViewIfNeeded();
    },
    run: async (c) => {
      const p = c.page;
      await c.chip("SNH-WD-05 · Permission validation");
      await c.stage(2);
      await c.line(0);
      await c.point(p.getByText(/lacks payments\.retry/).first(), { hover: 600 });
      await c.line(1);
      await c.point(p.locator('[data-tour="run"]'), { click: true, hover: 300 });
      const waiting = p.getByText("Objective awaiting Finance approval");
      await expect(waiting).toBeVisible({ timeout: 90_000 });
      observed.runHref = (await p.locator('a[href^="/executions/run_"]').first().getAttribute("href"))!;
      await c.point(waiting, { hover: 700 });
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
    title: "Execution and failure recovery",
    reqs: ["Execute permitted actions", "Detect failures", "Recover or request clarification"],
    lines: [
      { text: `We inject a sandbox fault: the gateway will lose its next ${P.lostResponsesInjected} responses. Finance approves.`, say: `We inject a sandbox fault. The gateway will lose its next ${w(P.lostResponsesInjected)} responses. Finance approves.` },
      { text: "Blindly retrying could charge a customer twice. AXIOM checks each idempotency key against the gateway ledger instead.", say: "Blindly retrying could charge a customer twice. Axiom checks each idempotency key against the gateway ledger instead." },
      { text: `Result: ${P.recovered} charged, ${P.declinedOnRetry} declined, and ${P.lostResponsesInjected} recovered from lost responses, each charged exactly once.`, say: `The result: ${w(P.recovered)} charged, ${w(P.declinedOnRetry)} declined, and ${w(P.lostResponsesInjected)} recovered from lost responses, each charged exactly once.` },
    ],
    run: async (c) => {
      const p = c.page;
      await c.chip("SNH-WD-05 · Detect failures");
      await c.line(0);
      const controls = p.locator('[data-tour="sandbox-controls"]');
      await c.point(controls.getByRole("button", { name: /Sandbox controls/ }), { click: true });
      await c.point(controls.getByRole("button", { name: /Lost responses/ }), { click: true, hover: 300 });
      await c.stage(3);
      await c.chip("SNH-WD-05 · Execute permitted actions");
      await c.point(p.locator('[data-tour="approve"]'), { click: true, hover: 300 });
      await c.line(1);
      await c.chip("SNH-WD-05 · Recover");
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
      // The Finance run's audit events show the lost responses and how each was resolved from the ledger.
      await c.point(p.getByRole("link", { name: "Open run" }).first(), { click: true });
      await p.waitForURL(/\/executions\/run_/);
      const lost = p.getByText(/recovered from lost responses/).filter({ visible: true }).first();
      await expect(lost).toBeVisible({ timeout: 30_000 });
      observed.lostResponseText = (await lost.innerText()).slice(0, 200);
      await lost.scrollIntoViewIfNeeded();
      await c.point(lost, { hover: 300 });
      await c.zoom(lost, 1.3);
      await c.at(5);
      await c.zoom(null);
    },
  },
  {
    id: "s09-verify",
    title: "Verification and Intent Passport",
    reqs: ["State verification", "Auditable action trail"],
    lines: [
      { text: "A finished workflow is not proof. An independent query checks the database against the goal." },
      { text: `Every one of the ${P.failed} failed payments now has a known outcome: ${P.recovered} recovered, ${P.failed - P.recovered} escalated to people.`, say: `Every one of the ${w(P.failed)} failed payments now has a known outcome. ${w(P.recovered)} recovered, ${w(P.failed - P.recovered)} escalated to people.` },
      { text: `Every figure opens its records: these ${P.recovered} payments add up exactly to the headline.`, say: `Every figure opens its records. These ${w(P.recovered)} payments add up exactly to the headline.` },
      { text: "The Intent Passport, signed with Ed25519, ties the objective to every step and approval. It verifies; a tampered copy fails.", say: "The Intent Passport, signed with E D two five five one nine, ties the objective to every step and approval. It verifies. A tampered copy fails." },
    ],
    setup: async (page) => {
      await page.goto(new URL(String(observed.runHref), page.url()).href);
      await expect(page.locator('[data-tour="lifecycle"]')).toContainText(`${P.recovered} of ${P.eligible}`, { timeout: 30_000 });
    },
    run: async (c) => {
      const p = c.page;
      await c.chip("SNH-WD-05 · State verification");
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
          { head: "After", accent: true, items: [{ value: String(P.recovered), label: "recovered", accent: true }, { value: String(P.failed - P.recovered), label: "escalated for review" }, { value: String(P.duplicateCharges), label: "duplicate charges" }] },
        ],
        foot: `${inr(P.recoveredAmount)} recovered · ${P.failed} of ${P.failed} payments accounted for`,
        note: "Simulated gateway · synthetic data · read back from the database after execution",
      });
      await c.at(4.2);
      await p.waitForTimeout(1400);
      await c.card(null);
      await c.line(2);
      const rec = life.getByRole("link", { name: /^Recovered/ });
      await c.point(rec, { click: true });
      const adds = p.getByText(`Adds up to the headline (${P.recovered} · ${inr(P.recoveredAmount)})`);
      await expect(adds).toBeVisible({ timeout: 30_000 });
      await expect(p.locator("tbody tr")).toHaveCount(P.recovered);
      observed.evidenceRows = P.recovered;
      await c.point(adds, { hover: 300 });
      await c.zoom(adds, 1.25);
      await c.at(3.6);
      await c.zoom(null);
      await p.goto(new URL(`${observed.runHref}#passport`, p.url()).href);
      await c.line(3);
      await c.chip("SNH-WD-05 · Auditable action trail");
      await c.stage(5);
      const passport = p.locator("section#passport");
      await passport.scrollIntoViewIfNeeded();
      await c.point(passport.getByRole("button", { name: /Verify receipt/ }), { click: true, hover: 300 });
      await expect(passport.getByRole("status")).toContainText("Ed25519 signature valid", { timeout: 30_000 });
      observed.passport = await passport.getByRole("status").innerText();
      await p.waitForTimeout(1000);
      await c.point(passport.getByRole("button", { name: /Try a tampered copy/ }), { click: true, hover: 300 });
      await expect(passport.getByRole("status")).toContainText(/Tampered copy/, { timeout: 30_000 });
      observed.tampered = await passport.getByRole("status").innerText();
      await c.point(passport.getByRole("status"), { hover: 300 });
      await c.zoom(passport.getByRole("status"), 1.25);
      await p.waitForTimeout(2600);
      await c.zoom(null);
    },
  },
  {
    id: "s10-examples",
    title: "The official examples",
    reqs: ["Official examples with context"],
    lines: [
      { text: "Now the three official examples, using what is selected. I need to compare these three products." },
      { text: "Find why this payment failed: the selected payment, and its recorded failure reason." },
      { text: "Prepare this report using last month's data: the report is built and its totals are verified against the database." },
    ],
    setup: async (page, base) => {
      await switchRoleQuiet(page, "Operations Analyst");
      await page.goto(`${base}/products`);
      await expect(page.getByRole("checkbox", { name: /^Select (?!all)/ }).first()).toBeVisible();
      await set(page, { card: null, stage: -1 });
    },
    run: async (c) => {
      const p = c.page;
      await c.chip("SNH-WD-05 · Official examples");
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
      await p.goto(`${origin(p)}/payments?status=failed`);
      await c.line(1);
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
      await c.point(p.getByText(id).first(), { hover: 300 });
      await c.point(why, { hover: 300 });
      await c.zoom(why, 1.25);
      await p.waitForTimeout(600);
      await c.zoom(null);
      await p.goto(`${origin(p)}/reports`);
      await c.line(2);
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
      await p.waitForTimeout(1000);
      await c.zoom(null);
    },
  },
  {
    id: "s11-evaluation",
    title: "Engineering evaluation",
    reqs: ["Evaluation", "Clarification"],
    lines: [
      { text: `Every claim is measured. All ${M.coverage.total} SNH-WD-05 requirements map to passing tests.`, say: `Every claim is measured. All ${w(M.coverage.total)} S N H, W D zero five requirements map to passing tests.` },
      { text: `${B.unseenIntent.passed} of ${B.unseenIntent.total} held-out objectives compile correctly, every clarification case asks first, and the planner matches a brute-force solver in all ${B.plannerOptimality.total} cases.`, say: `${w(B.unseenIntent.passed)} of ${w(B.unseenIntent.total)} held-out objectives compile correctly, every clarification case asks first, and the planner matches a brute-force solver in all ${B.plannerOptimality.total} cases.` },
      { text: `${B.authorization.passed} of ${B.authorization.total} authorization checks and ${B.challenges.passed} of ${B.challenges.total} red-team challenges pass.`, say: `${w(B.authorization.passed)} of ${w(B.authorization.total)} authorization checks, and ${w(B.challenges.passed)} of ${w(B.challenges.total)} red-team challenges pass.` },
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
      const verified = cov.getByText(`${M.coverage.verified} of ${M.coverage.total} verified`).first();
      await expect(verified).toBeVisible();
      await c.point(verified, { hover: 700 });
      await c.point(cov.getByText("Recover, or request clarification").first(), { hover: 400 });
      const res = p.getByText("Intent · Holdout v2").first();
      await res.scrollIntoViewIfNeeded();
      for (const v of [`${B.unseenIntent.passed}/${B.unseenIntent.total}`, `${B.clarification.passed}/${B.clarification.total}`, `${B.plannerOptimality.passed}/${B.plannerOptimality.total}`, `${B.authorization.passed}/${B.authorization.total}`]) {
        await expect(p.getByText(v).first()).toBeVisible();
      }
      expect(B.clarification.passed).toBe(B.clarification.total);
      await c.line(1);
      await c.card({
        full: true,
        kicker: `Evaluation Lab · build ${B.build} · run ${B.runId}`,
        title: "Measured, not claimed",
        cols: [
          { items: [{ value: `${B.unseenIntent.passed}/${B.unseenIntent.total}`, label: "held-out objectives" }, { value: `${B.clarification.passed}/${B.clarification.total}`, label: "clarification", accent: true }, { value: `${B.plannerOptimality.passed}/${B.plannerOptimality.total}`, label: "planner optimal" }] },
          { items: [{ value: `${B.authorization.passed}/${B.authorization.total}`, label: "authorization" }, { value: `${B.challenges.passed}/${B.challenges.total}`, label: "red-team challenges", accent: true }] },
        ],
        note: "Held-out v2 was first scored at 38/40; one clarification miss was fixed afterwards and is labelled in the Lab",
      });
      await c.at(5.5);
      await c.card(null);
      await c.point(res, { hover: 300 });
      await c.point(p.getByText("Clarification", { exact: true }).first(), { hover: 600 });
      await c.line(2);
      await c.point(p.getByText("Authorization", { exact: true }).first(), { hover: 600 });
      await c.point(p.getByText("Planner optimality").first(), { hover: 900 });
    },
  },
  {
    id: "s12-close",
    title: "Closing: challenge AXIOM",
    reqs: [],
    lines: [
      { text: "Don't take our word for it. Open AXIOM, challenge its decisions, and verify the results yourself.", say: "Don't take our word for it. Open Axiom, challenge its decisions, and verify the results yourself." },
      { text: "AXIOM OS. Stop navigating. Start accomplishing.", say: "Axiom O S. Stop navigating. Start accomplishing." },
    ],
    setup: async (page) => {
      await page.goto(file("end.html"));
      await set(page, { x: -80, y: -80, chip: "", cap: "", card: null, stage: -1, key: "" });
    },
    run: async (c) => {
      await c.page.reload();
      await c.page.waitForTimeout(400);
      await c.line(0);
      await c.line(1);
    },
    tail: 3.2,
  },
];
