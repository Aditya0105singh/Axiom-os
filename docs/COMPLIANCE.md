# SNH-WD-05 compliance matrix

Every row links an official requirement to the code that implements it, the automated test that checks it, the
observed result and where to see it in the app. "Observed" means the test passed in the run recorded at the
bottom. Nothing here is claimed without a passing test.

Video timestamps refer to `AXIOM_OS_SNH_WD_05_Final_Demo.mp4` (4:57); see `video/requirement-timestamps.md`.

## Problem statement requirements

| # | Official requirement | Implementation | Test (file › case) | Observed | UI evidence | Video | Limitation |
|---|---|---|---|---|---|---|---|
| 1 | Understand user intent | `src/engine/compiler.ts`, `lexicon.ts` (deterministic rules + chrono-node dates) | `src/engine/compiler.test.ts`; holdout in `src/engine/benchmark/intent-cases.ts` | Holdout v2 38/40 (95%) on first scoring, 39/40 after fixing H2-040; dev 84/84; clarification 4/4 | Plan panel "Understood as"; Evaluation Lab › Results | 0:00, 0:40, 1:01 | Rule-based: phrasings outside the lexicon are refused or clarified, not guessed (2 holdout misses are safe refusals) |
| 1a | Context: "these three products" | `context-from-route.ts`, selection store, `compiler.ts` selection handling | `e2e/official.spec.ts` › “I need to compare these three products.” | Pass: exactly the 3 ticked products compared, no follow-up question | Products › tick 3 › selection bar | 3:41 | Selection is per page; it is not carried across unrelated pages |
| 1b | Context: "this payment" | same | `e2e/official.spec.ts` › “Find why this payment failed.” | Pass: resolves to the ticked payment; its recorded reason is shown | Payments › tick 1 failed payment | 3:41 | Without a selection AXIOM asks which payment (by design) |
| 1c | Context: "this report… last month" | `compiler.ts` sales report + `server/services/time.ts` (IST months) | `e2e/official.spec.ts` › “Prepare this report using last month's data.” | Pass: previous calendar month built, totals verified | Reports › Ctrl+K | 3:41 | One report type (sales) exists, so "this report" resolves to it |
| 2 | Convert intent into executable actions | `src/engine/registry.ts` (17 typed capabilities), `goals.ts` | `src/engine/flows.test.ts`, `planner.test.ts` | Pass | Plan panel steps; Intent Studio | 1:01 | Only registered capabilities can be planned; anything else is refused |
| 3 | Validate permissions | `src/engine/policy.ts`, checked at plan, approval **and** immediately before each write | `src/engine/security.test.ts` (forged steps, revoked permissions, client-sent roles ignored); policy matrix 90/90 | Pass | Plan panel "Not permitted" lane; Settings › permissions | 2:03, 2:19 | Roles are fixed (3 demo roles) |
| 4 | Construct the **shortest valid** workflow | `src/engine/planner.ts`: uniform-cost search over fact bitmasks, permission-pruned | `src/engine/planner-reference.test.ts` (independent brute-force solver: 10 goals × 3 roles × 59 starting states) and `benchmark/planner-check.ts` | Pass: equal optimal cost in every case | Plan panel cost, alternatives and pruned options; IntentLens | 1:01 | Optimal within the modelled facts, registered capabilities and declared costs; see "Planner scope" below |
| 4a | Shortest path **from where the user is** | `nav-target.ts`, `goals.ts › initialFacts`, `app.refine_filters` | `src/engine/nav-context.test.ts`; `e2e/official.spec.ts` › same objective from different starting views | From Home: 1 step (cost 2). From Orders+Delivered: 1 cheaper step that adds only the city. From the finished view: **0 steps** | Workspace "Objective already satisfied"; Executions › step "Apply the missing filters" | 1:35 | Starting state comes from the route, filters and selection the page sends, not from arbitrary DOM state |
| 5 | Execute permitted actions | `src/engine/runtime/*`, `pipeline.ts`; the manual UI uses the same `server/services/*` | `src/engine/flows.test.ts` › charges each approved payment exactly once… | Pass | Workspace run; Payments table updates | 2:44 | Payments run against the sandbox gateway only |
| 6 | Detect failures | `runtime/faults.ts` (injectable gateway faults), per-step verifiers | `flows.test.ts` › lost gateway response, transient outages; `benchmark/challenges.ts` | Pass | Approval panel › sandbox fault injection (gateway down / response lost); run timeline | 2:44 | Faults are injected in the sandbox gateway; no real PSP |
| 7 | Recover, or request clarification | Ledger reconciliation + backoff (`runtime/retry.ts`); escalation tasks; clarification in `compiler.ts` | `flows.test.ts` › recovers from a lost response without charging twice; `phase-c.test.ts` › resumes an interrupted run exactly once; `edge-cases.test.ts` | Pass: 0 double charges; unknown cities, exact amounts and ambiguous objectives ask instead of guessing | Clarification card with options; Approvals; Tasks | 2:03, 2:44 | Never blindly retries a financial action after an ambiguous timeout: reconciles first |
| 8 | Auditable action trail | `server/services/audit.ts`; Ed25519-signed Intent Passport (`passport-key.ts`) | `passport-contract.test.ts` › tampered receipt rejected, offline verification; `security.test.ts` › audit CSV permissions | Pass | Activity log (filter + CSV); Executions › Intent Passport | 3:09 | Legacy HMAC receipts verify only on the server |
| 9 | Verify application state | Per-capability `verify()` against DB/gateway; navigation receipt reads filters back from the page URL (`nav-receipt.ts`) | `report-totals.test.ts`; `lifecycle.test.ts`; `e2e/official.spec.ts` (URL params + every visible row checked) | Pass | "Completed and verified against the database"; "Opened by AXIOM · verified" | 3:09 | Navigation verification covers route and filters in the URL plus rendered rows, not pixel-level UI |
| — | Guided demo on real state | `src/lib/tour/scenario.ts` (single definition), `components/tour/*`, demo sandbox in `server/auth/session.ts` | `e2e/tour.spec.ts` (desktop and phone) | Pass: 15 charged, 5 declined, 3 recovered from lost responses; summary 9/9 from recorded state | Landing › Guided demo; Help panel | — | The visitor performs the run, role switch, fault and approval; the tour never does |
| — | Numbers backed by records | `server/services/evidence.ts`, `server/seed/expected.ts` | `src/server/seed/scenario.test.ts` | Pass: every figure reconciles with its records; seeded data matches the scenario | Executions › evidence; Data & methodology | 3:09 | Evidence covers payment objectives |
| — | Not simply a chatbot | Adaptive workspace composed from a typed spec (`ui-composer.ts`); intent enters through a command bar | `ui-composer.test.ts`; `e2e/smoke.spec.ts` | Pass | No chat bubbles: results are changed app state and views | 0:00 | — |

## Execution safety

| Concern | Where | Test | Observed |
|---|---|---|---|
| Server-side authorization only | `server/auth/*`, `policy.ts` | `security.test.ts` › client-sent role ignored | Pass |
| Stale approvals | version column + preview digest | `flows.test.ts` › expires the approval when a previewed record changed | Pass, 0 charges |
| Duplicate execution | idempotency keys, gateway dedupe | `flows.test.ts` › can't be approved twice; dedupes by idempotency key | Pass |
| Objective status across a Finance handoff | `pipeline.ts` linked runs | `lifecycle.test.ts` › analyst run is verified, but the objective waits for Finance | Pass: not reported as complete until Finance finishes |
| Sandbox isolation between visitors | per-visitor Postgres schema (`sandbox.ts`) | `e2e/sandbox.spec.ts` › visitor B's reset leaves visitor A's runs untouched | Pass |
| Prompt injection in data | record fields are data | `security.test.ts` › instruction inside a customer note is never executed | Pass |

## Planner scope (what "shortest" means here)

- **State space:** 18 abstract facts (`src/engine/types.ts › FACTS`). Facts only accumulate, so the space is at
  most 2¹⁸ states, and the relevant part for any goal is much smaller.
- **Actions:** the 17 registered capabilities, filtered by the actor's permissions and by relevance to the goal.
- **Cost:** each capability declares its cost (user-visible effort plus risk). Opening a page with filters costs 2;
  adjusting filters on the page you are already on costs 1. Cost is not a raw count of clicks.
- **Starting state:** facts that already hold, derived from the page route, its filters and the selected records
  (`goals.ts › initialFacts`). An already-satisfied objective plans 0 steps.
- **Optimality claim:** the returned plan has the minimum total declared cost among all valid sequences of
  permitted, registered capabilities. This is checked against an independent brute-force solver. It is **not** a
  claim about workflows outside the model.
- **Budget:** search stops after 5,000 state expansions. The modelled goals need fewer than 500 (tested). If the
  budget ever ran out, the result says *"not proven unreachable"*. It is never reported as impossible
  (`planner-reference.test.ts › search budget`).
- **Alternatives:** up to 3 costlier valid alternatives are shown. That is a sample, not an exhaustive list.
  Capabilities that are not permitted or not needed are listed as pruned, with the reason.

## Known limitations

- The compiler is rule-based. Unfamiliar phrasings get a clarification or a refusal, never a guessed workflow.
  An LLM provider can sit behind the same `IntentProvider` interface, but none is used.
- One commerce domain is implemented. HR, manufacturing and ERP appear only as possible extensions.
- There is no exact-amount filter; AXIOM offers "at least" instead and says so.
- The interaction study counts deliberate actions in our own UI. It is not a study with users.

## Run record

| Date | Where | Suites | Result |
|---|---|---|---|
| 3 Dec 2026 | localhost | Vitest (all unit + integration) | all passed |
| 3 Dec 2026 | localhost | Playwright official (6), smoke (15), a11y (14), sandbox (1) | all passed |
| 3 Dec 2026 | localhost | Playwright tour (2), a11y (16) | all passed |
| 3 Dec 2026 | https://axiom-os-one.vercel.app | Playwright official, smoke, a11y | recorded after deploy |

The Evaluation Lab's coverage section reads `src/engine/benchmark/coverage.json`, written by `scripts/record-coverage.ts`
with the date, commit and per-requirement test results.
