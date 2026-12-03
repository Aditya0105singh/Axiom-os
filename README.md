# AXIOM OS

**Stop navigating. Start accomplishing.**

AXIOM is an intent-native commerce operations app, built solo for SNH'26 (Web Development track),
problem statement **SNH-WD-05 — WebIntentOS: Intent-Based Web Navigation**.

**Live demo:** https://axiom-os-one.vercel.app. Pick a demo account; each visitor gets a private sandbox.

You state an objective. AXIOM compiles it into a typed goal and plans the shortest valid workflow over registered
capabilities, starting from where you are in the app. It checks permissions, previews every change and executes
against real database state. It then verifies the outcome and records a signed audit trail. The language layer
only *proposes*; deterministic code plans, authorizes, executes and verifies.

> **Status (3 Dec 2026): feature-complete.** All nine official requirements are implemented and tested.
> That includes approvals, sandbox payment retries with fault injection and ledger reconciliation, Finance
> handoffs, and signed Intent Passports. The requirement-by-requirement evidence is in
> **[docs/COMPLIANCE.md](docs/COMPLIANCE.md)**.

## Try it

**Guided demo.** On the landing page (or **Help → Start guided demo**), eleven short steps walk one objective from
intent to verified result in a fresh sandbox of its own. The tour opens pages and outlines the element each step is
about; running the plan, switching to Finance, injecting a gateway fault and approving are done by you through the
app's own controls, and the tour only moves on once the database shows they happened. It ends on a summary built
from recorded state, and **Exit** returns you to your own data and account.

**On your own.** Sign in, then type into the box on Home (or press **Ctrl+K** anywhere). These are the problem
statement's own examples; the landing page and Help panel can set their context up for you:

| Example | Context to set first | What happens |
|---|---|---|
| *I need to compare these three products.* | Tick three products on **Products** and type into the selection bar | Compares exactly those three. It doesn't ask which products. |
| *Find why this payment failed.* | Tick one failed payment on **Payments** | Reports that payment's recorded failure reason and what you may do next |
| *Prepare this report using last month's data.* | Open **Reports** | Builds the previous calendar month's sales report (IST) and verifies its totals |

Also try:
- *Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest*: approval, sandbox
  gateway, reconciliation. Run it as each role to see three different valid plans.
- *Show delivered orders from Pune* from Home, then from Orders with Delivered already set, then from the
  finished view. You get 1 step (open the view), 1 cheaper step (add the missing filter) and **0 steps**
  ("already satisfied").

## Evidence

All numbers come from runners in this repo. The Evaluation Lab (`/evaluation`) re-runs them live.

| Suite | Result |
|---|---|
| Intent understanding, holdout v2 (40 unseen phrasings) | 38/40 (95%) on first scoring; 39/40 after fixing one clarification miss (H2-040) |
| Planner vs. independent brute-force solver | Equal optimal cost in every case: benchmark objectives × 3 roles, plus 10 goals × 3 roles × 59 starting states |
| Policy engine vs. role → permission matrix | 90/90 |
| Red-team challenges (forged plans, stale approvals, duplicates, lost gateway responses, prompt injection…) | 9/9 |
| Compile + plan latency | p95 under 2 ms |
| Measured with Playwright: "Delivered orders from Pune over ₹50,000" | 6 actions in the conventional UI, 2 with AXIOM |

Every headline figure of a payment objective opens its **evidence**: the exact records the run stored at execution,
re-read now, with a check that they add up to the figure (`/executions/<run>/evidence`).

How to reproduce:

```bash
npm test                                                    # unit + integration (Vitest)
npx playwright test e2e/official.spec.ts                    # official examples + navigation from 3 starting views
npx playwright test e2e/tour.spec.ts                        # the guided demo, desktop and phone, against expected outcomes
npx tsx scripts/record-coverage.ts                          # re-record SNH-WD-05 coverage shown in the Evaluation Lab
BASE_URL=https://axiom-os-one.vercel.app npx playwright test e2e/smoke.spec.ts e2e/a11y.spec.ts e2e/official.spec.ts
```

## Demo video

`AXIOM_OS_SNH_WD_05_Final_Demo.mp4` (4:57, 1920×1080, captioned, AI narration) is recorded on the live site by
`video/record.ts`: Playwright drives the real app, every spoken figure comes from `video/demo-evidence.json`, and each
scene asserts the app shows that figure before the take is kept. Payments run against the simulated sandbox gateway.

| SNH-WD-05 requirement | Timestamp |
|---|---|
| 1. Intent interpretation | 0:00, 0:37, 0:57 |
| 2. Intent → executable actions | 0:57 |
| 3. Permission validation (incl. a rejected bypass request) | 1:53, 2:09 |
| 4. Shortest valid workflow (incl. zero-action case) | 0:00, 0:57, 1:27 |
| 5. Execute permitted actions | 2:33 |
| 6. Detect failures | 2:33 |
| 7. Recover or request clarification | 1:53 (clarification), 2:33 (recovery) |
| 8. Auditable action trail | 2:57 |
| 9. State verification | 2:57 |
| Official examples (products, payment, report) | 3:28 |
| The complete app: dashboard, orders, tasks, phone (light and dark) | 4:00 |
| Evaluation Lab | 4:16 |

Storyboard, narration, captions and a measured quality report are in [`video/`](video/).

## Run it locally

Requires Node 22+.

```bash
npm install
npm run dev
```

Open http://localhost:3000 and pick a demo account. No database setup is needed: in development AXIOM runs an
embedded Postgres (PGlite) in memory and seeds it on the first request.

| Account | Can | Cannot |
|---|---|---|
| Operations Analyst | Investigate, report, create review tasks | Write to payments, orders or stock |
| Operations Manager | Cancel orders, draft restocks, approve ops actions | Retry or refund payments (hands off to Finance) |
| Finance Manager | Retry and refund payments, approve financial actions | Draft restocks |

Switch roles and **Reset demo data** from the user menu.

## Deploy (Vercel + Neon)

See [docs/DEPLOY.md](docs/DEPLOY.md). Required variables: `DATABASE_URL` (or the Neon integration's
`POSTGRES_URL`), `SESSION_SECRET`, `PASSPORT_SIGNING_KEY`, `CRON_SECRET`. The build migrates and seeds the database
(`npm run db:ensure`). Each visitor's sandbox is a separate Postgres schema, reset daily by cron.

## Verifying an Intent Passport

Every run's receipt (Executions → run → JSON) is signed with AXIOM's Ed25519 key. Anyone can verify it with the
public key at `/.well-known/axiom-passport.pub`, without trusting the server:

```
npx tsx scripts/verify-passport.ts intent-passport-run_….json https://axiom-os-one.vercel.app/.well-known/axiom-passport.pub
```

The script recomputes the SHA-256 digest and checks the signature. Change any field and verification fails.

## Architecture

```
src/engine/          compiler → goals → planner (uniform-cost search) → policy → runtime (execute + verify) → ui-composer
src/engine/runtime/  capability implementations: payments, catalog, navigation, sandbox gateway faults
src/engine/benchmark intent cases, challenges, reference planner check, measured interactions
src/server/services/ the same service functions the manual UI uses
src/server/db/       Drizzle schema; Postgres (Neon) in production, PGlite in development
src/app/(app)/       Home, Intent workspace, Studio, IntentLens, Executions, Approvals, Orders, Payments, Products, …
```

Details: [docs/ENGINEERING.md](docs/ENGINEERING.md) (engineering contract) · [docs/EVALUATION.md](docs/EVALUATION.md)
(methodology) · [docs/COMPLIANCE.md](docs/COMPLIANCE.md) (requirement matrix and known limitations) ·
[docs/THIRD_PARTY.md](docs/THIRD_PARTY.md) (libraries and AI-assisted development).

## Data

The dataset, its planted payment incident and the outcomes it must produce are documented in
[`datasets/README.md`](datasets/README.md) and shown in the app under **Help → Data & methodology**.

All data is synthetic, generated by a seeded script (`src/server/seed/generate.ts`) in INR with fictional brands.
Timestamps are anchored to *now*, so the "payment failures in the last 24 hours" scenario exists whenever the app is
opened. One customer note contains a deliberate prompt-injection string, to show that record fields are treated as
data, never as instructions. Payments go to a clearly labelled **sandbox gateway**; no real money moves.
