# AXIOM OS

**Stop navigating. Start accomplishing.**

AXIOM is an intent-native commerce operations app. You say what you want done in one sentence; AXIOM works out the
shortest safe way to do it, checks you are allowed to, does the work on real data, and proves the result.

Built solo for **SNH'26 (Web Development track)**, problem statement
**SNH-WD-05 — WebIntentOS: Intent-Based Web Navigation**.

| | |
|---|---|
| **Live app** | https://axiom-os-one.vercel.app (pick a demo account; every visitor gets a private sandbox) |
| **Demo video** | [YouTube](https://youtu.be/prLIMw-un5s) (4:57) · [MP4 on Google Drive](https://drive.google.com/file/d/1CHepVElN2aD7P1-qM3rZTbOGn7ilkVEm/view?usp=sharing) |
| **Presentation** | [AXIOM_OS_SNH_WD_05_Presentation](https://docs.google.com/presentation/d/1uidncj_7Ow0KMPsA-mG-vbwcQVuGpjiA/edit?usp=sharing) (Google Slides) |
| **Source code** | https://github.com/Aditya0105singh/Axiom-os |
| **Requirement evidence** | [docs/COMPLIANCE.md](docs/COMPLIANCE.md): each requirement → code → test → result |

---

## Contents

1. [The problem](#1-the-problem)
2. [The idea in one picture](#2-the-idea-in-one-picture)
3. [System architecture](#3-system-architecture)
4. [The intent engine, stage by stage](#4-the-intent-engine-stage-by-stage)
5. [A full run, end to end](#5-a-full-run-end-to-end)
6. [Safety guarantees](#6-safety-guarantees)
7. [Data and per-visitor sandboxes](#7-data-and-per-visitor-sandboxes)
8. [How each official requirement is met](#8-how-each-official-requirement-is-met)
9. [Evidence and benchmarks](#9-evidence-and-benchmarks)
10. [Try it](#10-try-it)
11. [Run it locally](#11-run-it-locally)
12. [Repository layout](#12-repository-layout)
13. [Tech stack](#13-tech-stack)
14. [Known limitations](#14-known-limitations)

---

## 1. The problem

Business web apps make people translate every goal into a chain of menus, filters, forms and buttons.

| Goal | Conventional UI | With AXIOM |
|---|---|---|
| "Delivered orders from Pune over ₹50,000" | 6 manual actions (measured with Playwright) | 2 actions |
| "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest" | Investigate each payment, check who may retry, retry by hand, open review tasks, confirm outcomes | One sentence, one approval |

The second case is also risky: a careless retry after a timeout can **charge a customer twice**, and nothing proves
the work was done correctly. AXIOM is built around removing both the clicks and the risk.

## 2. The idea in one picture

```mermaid
flowchart LR
    U(["You: one sentence"]) --> A
    subgraph AXIOM["AXIOM intent engine"]
        direction LR
        A["1 · Understand<br/>sentence → typed goal"] --> B["2 · Plan<br/>shortest valid workflow"]
        B --> C["3 · Permit<br/>role policy, approvals"]
        C --> D["4 · Execute<br/>real database writes"]
        D --> E["5 · Verify<br/>re-check + signed receipt"]
    end
    E --> R(["Changed app state<br/>+ Intent Passport"])
```

**The core design rule:** the language layer only *proposes* a typed goal. Everything after that (planning,
authorization, execution and verification) is deterministic, typed code that can be tested and benchmarked.
There is no chat window: intent comes in through a command bar (**Ctrl+K**) or the box on Home, and the result is
a changed application plus a workspace composed around your objective, not a text reply.

## 3. System architecture

AXIOM is a single Next.js deployment (a modular monolith): the UI, API and engine are one TypeScript codebase.

```mermaid
flowchart TB
    subgraph Browser
        CMD["Command bar (Ctrl+K)<br/>Home intent box<br/>Selection bar ('these three products')"]
        PAGES["Manual pages<br/>Orders · Payments · Products · Tasks · Reports"]
        VIEWS["Engine views<br/>Workspace · Intent Studio · IntentLens<br/>Executions · Approvals · Evaluation Lab"]
    end

    subgraph Server["Next.js server (Vercel)"]
        API["Route handlers + server actions<br/>session from signed httpOnly cookie"]
        subgraph Engine["src/engine (deterministic)"]
            COMP["Compiler<br/>rules + lexicon + chrono-node"]
            REG["Capability registry<br/>17 typed capabilities"]
            PLAN["Planner<br/>uniform-cost search"]
            POL["Policy<br/>plan · approve · execute"]
            RUN["Runtime<br/>execute + per-step verify"]
            UIC["UI composer<br/>goal + plan → workspace spec"]
        end
        SVC["src/server/services<br/>the same functions the manual pages use"]
        PASS["Intent Passport signer<br/>Ed25519"]
    end

    subgraph Data
        PG[("PostgreSQL (Neon)<br/>one schema per visitor sandbox")]
        GW["Sandbox payment gateway<br/>fault injection + ledger"]
    end

    CMD --> API
    PAGES --> API
    VIEWS --> API
    API --> COMP --> PLAN
    REG --> PLAN
    PLAN --> POL --> RUN
    RUN --> SVC
    PAGES -. same services .-> SVC
    SVC --> PG
    RUN --> GW
    RUN --> UIC --> VIEWS
    RUN --> PASS --> PG
```

Three decisions hold the design together:

1. **One set of services.** Clicking "Retry" on the Payments page and AXIOM retrying a payment call the *same*
   function in `src/server/services/`. AXIOM never has a private back door into the data.
2. **Authority comes from the server only.** The role and user id come from the signed session cookie. A role,
   user id or plan step sent by the client is ignored.
3. **Everything is typed.** Intents, capability inputs, workspace specs and API bodies are Zod schemas. Predicates
   are typed functions, never evaluated strings. The compiler never emits HTML or JSX.

## 4. The intent engine, stage by stage

| Stage | Code | What it does | What it guarantees |
|---|---|---|---|
| **Understand** | `src/engine/compiler.ts`, `lexicon.ts`, `providers.ts` | Turns the sentence into a typed goal (e.g. `resolve_payment_failures` with range, outcomes, scope). Uses page context: the route, active filters and ticked records, so *"this payment"* means the one you selected. | Unsure → asks a clarification question with options. Unsupported or unsafe → refuses with a reason. It never guesses a workflow. |
| **Map to actions** | `src/engine/registry.ts`, `goals.ts` | Each of the **17 capabilities** declares: input schema, preconditions, effects, postconditions, permission, risk, whether approval is needed, idempotency and cost. | Only registered capabilities can ever be planned or run. |
| **Plan** | `src/engine/planner.ts` | Uniform-cost search over abstract fact states, starting from **where you already are** in the app. Shows the alternatives it considered and the options it pruned. | The cheapest valid sequence *within the modelled facts, registered actions and declared costs*. Checked against an independent brute-force solver. 0 steps if the page already shows the answer. |
| **Permit** | `src/engine/policy.ts` | Checks the actor's role against each step at **plan time, approval time and again right before every write**. Restricted steps become an approval request or a handoff to the right role. | A step the role can't perform is never executed, even with a forged plan or a revoked permission. |
| **Execute** | `src/engine/pipeline.ts`, `runtime/*` | Runs approved steps against the database in transactions, with idempotency keys and a `version` column. Payments go to the sandbox gateway. | Each approved payment is charged at most once. A stale preview is invalidated and needs a fresh approval. |
| **Detect + recover** | `runtime/retry.ts`, `runtime/faults.ts` | After a lost response or an outage, the gateway ledger is **reconciled before any retry**, with backoff. Payments that can't be recovered become review tasks for a person. | No blind retry after an ambiguous timeout, so no double charge. |
| **Verify + audit** | per-step verifiers, `server/services/audit.ts`, `passport-key.ts` | Re-reads the database to confirm each postcondition. Every step writes an audit event with before/after state. The run ends with an **Intent Passport**: a receipt signed with Ed25519. | Anyone can verify a receipt offline with the public key, and any edit breaks the signature. |
| **Compose UI** | `src/engine/ui-composer.ts` | Goal + plan + run → a declarative workspace spec (metrics, tables, approval panel, tasks, trace) rendered from a fixed component registry. | The interface is generated deterministically from the spec, never from model output. |

**About the language model.** The compiler is a deterministic rule and lexicon engine. A language model
(Gemini) can be enabled as an optional fallback with `GEMINI_API_KEY`. It is only consulted when the rules find no
match, it never sees record data, it cannot override a refusal, and its output passes the same scope checks.
The benchmark figures below come from the rules compiler.

## 5. A full run, end to end

The flagship objective: *"Find why payments failed in the last 24 hours, retry eligible ones and escalate the
rest"*, typed by an **Operations Analyst**, who is not allowed to retry payments.

```mermaid
sequenceDiagram
    actor Analyst as Operations Analyst
    participant E as AXIOM engine
    participant DB as Postgres (visitor sandbox)
    actor Finance as Finance Manager
    participant GW as Sandbox gateway

    Analyst->>E: one sentence
    E->>E: compile → typed goal (last 24 h, retry + escalate)
    E->>DB: find failed payments, diagnose causes, check eligibility
    E->>E: plan: the shortest valid workflow for this role
    E-->>Analyst: preview: 20 eligible, 7 need review, retry needs Finance
    E->>DB: create review tasks, hand the retry to Finance
    Finance->>E: approve the previewed records
    E->>E: policy re-check right before each write
    E->>GW: retry each eligible payment (idempotency key)
    GW--xE: injected fault: lost response
    E->>GW: reconcile against the ledger before retrying
    E->>DB: write outcomes, declined retries become review tasks
    E->>DB: verify every postcondition, write audit events
    E-->>Analyst: workspace + signed Intent Passport
```

In the demo data this ends with **15 of 20 eligible payments recovered (₹14,34,546.63), 12 review tasks created
and 0 duplicate charges**. Run the same sentence as a different role and the plan is different, because the planner
only uses steps that role is permitted to take.

## 6. Safety guarantees

| Risk | How AXIOM handles it | Proven by |
|---|---|---|
| Doing something the user isn't allowed to do | Policy checked at plan, approval and execute time; role from the server session only | `src/engine/security.test.ts`, policy matrix 90/90 |
| Charging a customer twice | Idempotency keys; reconcile with the gateway ledger before any retry | `flows.test.ts` › recovers from a lost response without charging twice |
| Acting on an outdated preview | `version` column; if a previewed record changes, the approval expires and nothing is charged | Red-team challenge "stale" |
| Approving twice, or a crash mid-run | Approving twice, resending a gateway request or recovering a crashed run twice never charges twice | Red-team challenge "duplicate", `recovery-and-drafts.test.ts` |
| Guessing what the user meant | Clarification questions with options; refusal for unsupported goals | Holdout set, clarification and unsupported benchmarks |
| Prompt injection inside data | Record fields are treated as data, never as instructions; a planted malicious customer note has no effect | Red-team challenge "prompt injection" |
| Claiming success without proof | Independent verifiers re-read the database; evidence pages re-sum the stored records | `/executions/<run>/evidence` |
| Runaway automation | A kill switch blocks every write while reads keep working; an approval decided while paused charges nothing | `kill-switch.test.ts` |

## 7. Data and per-visitor sandboxes

- **Synthetic data only**, generated by a seeded script (`src/server/seed/generate.ts`), in INR with fictional
  customers and brands: 1,500 customers, 240 products, 5,000 orders, 5,000 payments.
- **Timestamps are anchored to *now***, so "failed payments in the last 24 hours" exists whenever the app is opened.
  The planted incident is 27 failed payments placed between 20 minutes and 12 hours before the copy was created.
- **Every visitor gets a private sandbox**: a separate Postgres schema, so one visitor's retries never change another
  visitor's data. A sandbox is refreshed automatically once it is older than 6 hours and its visitor has been away for
  20 minutes, and unused sandboxes are removed daily by cron.
- **Payments never touch real money.** They go to a clearly labelled sandbox gateway.

Full provenance: [datasets/README.md](datasets/README.md), and in the app under **Help → Data & methodology**.

## 8. How each official requirement is met

| # | SNH-WD-05 requirement | Where it lives | Video |
|---|---|---|---|
| 1 | Interpret user intent | `compiler.ts`, `lexicon.ts`, page context | 0:00, 0:37, 0:57 |
| 2 | Convert intent into executable actions | `registry.ts` (17 capabilities), `goals.ts` | 0:57 |
| 3 | Validate permissions | `policy.ts` at plan, approval and execute | 1:53, 2:09 |
| 4 | Construct the shortest valid workflow | `planner.ts` (uniform-cost search), `nav-target.ts` | 0:00, 0:57, 1:27 |
| 5 | Execute permitted actions | `pipeline.ts`, `runtime/*`, shared services | 2:33 |
| 6 | Detect failures | `runtime/faults.ts`, per-step verifiers | 2:33 |
| 7 | Recover or request clarification | `runtime/retry.ts`, review tasks, clarification cards | 1:53, 2:33 |
| 8 | Auditable action trail | audit events, Activity log, Intent Passport | 2:57 |
| 9 | Verify application state | independent verifiers, evidence pages | 2:57 |
| — | Official examples (products, payment, report) | `e2e/official.spec.ts` | 3:28 |
| — | The complete app: dashboard, orders, tasks, phone (light and dark) | `src/app/(app)/*` | 4:00 |
| — | Evaluation Lab | `src/engine/benchmark/*` | 4:16 |

Each row with its test file, observed result and limitation: **[docs/COMPLIANCE.md](docs/COMPLIANCE.md)**.

## 9. Evidence and benchmarks

All numbers are produced by runners in this repository. The Evaluation Lab (`/evaluation`) shows them in the app,
and can re-run the benchmark on a throwaway copy of the data.

| Suite | Result |
|---|---|
| Intent understanding, holdout v2 (40 unseen phrasings) | 38/40 on first scoring; 39/40 after fixing one clarification miss (H2-040) |
| Intent understanding, dev set | 84/84 |
| Planner vs. independent brute-force solver | Equal optimal cost in every case (387/387), including 10 goals × 3 roles × 59 starting states |
| Policy engine vs. role → permission matrix | 90/90 |
| Red-team challenges (forged plans, stale approvals, duplicates, lost gateway responses, prompt injection…) | 9/9 |
| Unit and integration tests (Vitest) | 200/200 |
| Compile + plan latency | p95 under 2 ms |
| "Delivered orders from Pune over ₹50,000", measured with Playwright | 6 actions in the conventional UI, 2 with AXIOM |

Reproduce:

```bash
npm test                                                    # unit + integration (Vitest)
npx playwright test e2e/official.spec.ts                    # official examples + navigation from 3 starting views
npx playwright test e2e/tour.spec.ts                        # the guided demo, desktop and phone
npx tsx scripts/record-coverage.ts                          # re-record SNH-WD-05 coverage shown in the Evaluation Lab
BASE_URL=https://axiom-os-one.vercel.app npx playwright test e2e/smoke.spec.ts e2e/a11y.spec.ts e2e/official.spec.ts
```

**Verify a receipt yourself.** Download any run's Intent Passport (Executions → run → JSON) and check it against
the public key, without trusting the server:

```bash
npx tsx scripts/verify-passport.ts intent-passport-run_….json https://axiom-os-one.vercel.app/.well-known/axiom-passport.pub
```

The script recomputes the SHA-256 digest and checks the Ed25519 signature. Change any field and it fails.

## 10. Try it

**Guided demo (about 5 minutes).** On the landing page, or **Help → Start guided demo**. Eleven short steps walk one
objective from intent to verified result in a fresh sandbox of its own. You run the plan, switch to Finance, inject
a gateway fault and approve, using the app's own controls. The tour only moves on once the database shows each step
happened, and it ends on a summary built from recorded state.

**On your own.** Sign in, then type into the box on Home or press **Ctrl+K** anywhere. The problem statement's own
examples:

| Say | Set this context first | What happens |
|---|---|---|
| *I need to compare these three products.* | Tick three products on **Products** | Compares exactly those three, without asking which |
| *Find why this payment failed.* | Tick one failed payment on **Payments** | Reports that payment's recorded failure reason and what you may do next |
| *Prepare this report using last month's data.* | Open **Reports** | Builds the previous calendar month's sales report (IST) and verifies its totals |

Also try *Show delivered orders from Pune* from Home, then from Orders with Delivered already set, then from the
finished view: **1 step, a cheaper 1 step, then 0 steps** ("already satisfied").

**Demo accounts**

| Role | Can | Cannot |
|---|---|---|
| Operations Analyst | Investigate, report, create review tasks | Write to payments, orders or stock |
| Operations Manager | Cancel orders, draft restocks, approve ops actions | Retry or refund payments (hands off to Finance) |
| Finance Manager | Retry and refund payments, approve financial actions | Draft restocks |

Switch roles and **Reset demo data** from the user menu.

## 11. Run it locally

Requires Node 22+.

```bash
npm install
npm run dev
```

Open http://localhost:3000 and pick a demo account. No database setup is needed: in development AXIOM runs an
embedded Postgres (PGlite) in memory and seeds it on the first request.

**Deploy (Vercel + Neon).** See [docs/DEPLOY.md](docs/DEPLOY.md) and [.env.example](.env.example). Required:
`DATABASE_URL` (or the Neon integration's `POSTGRES_URL`), `SESSION_SECRET`, `PASSPORT_SIGNING_KEY`, `CRON_SECRET`.
The build migrates and seeds the database (`npm run db:ensure`).

## 12. Repository layout

```
src/
├── engine/                 the intent engine (deterministic, framework-free logic)
│   ├── compiler.ts         sentence + page context → typed goal, clarification or refusal
│   ├── lexicon.ts          vocabulary, synonyms, cities, payment causes
│   ├── providers.ts        rules compiler first; optional model fallback behind the same interface
│   ├── registry.ts         the 17 typed capabilities
│   ├── goals.ts            goal → required facts; starting facts from the current page
│   ├── planner.ts          uniform-cost search over fact states
│   ├── policy.ts           role checks for plan, approve and execute phases
│   ├── pipeline.ts         submit → plan → approve → run → verify, persisted step by step
│   ├── runtime/            capability implementations, sandbox gateway faults, retry + reconcile
│   ├── ui-composer.ts      goal + plan + run → declarative workspace spec
│   ├── counterfactual.ts   "what if" planning (other role, no approver) without touching data
│   └── benchmark/          intent cases, red-team challenges, planner reference check
├── server/
│   ├── services/           business functions shared by the manual UI and the engine
│   ├── db/                 Drizzle schema, per-visitor sandbox connections
│   ├── auth/               signed cookie sessions, role → permission table
│   └── seed/               seeded synthetic data generator
├── app/
│   ├── (app)/              Home, Workspace, Intent Studio, IntentLens, Executions, Approvals,
│   │                       Overview, Orders, Payments, Products, Tasks, Reports, Activity log, Evaluation Lab
│   └── api/                runs, approvals, passports, reports, demo reset, cron
└── components/             UI: shell, intent workspace, inspectors, guided tour, charts
e2e/                        Playwright: official examples, tour, accessibility, interactions
docs/                       compliance matrix, evaluation method, engineering contract, deploy, third-party
datasets/                   dataset provenance
```

More detail: [docs/ENGINEERING.md](docs/ENGINEERING.md) (engineering contract) ·
[docs/EVALUATION.md](docs/EVALUATION.md) (benchmark method) · [docs/COMPLIANCE.md](docs/COMPLIANCE.md)
(requirement matrix) · [docs/THIRD_PARTY.md](docs/THIRD_PARTY.md) (libraries and AI-assisted development).

## 13. Tech stack

| Layer | Choice |
|---|---|
| App | Next.js 16 (App Router), React 19, TypeScript |
| UI | Tailwind CSS v4, shadcn/ui (Radix), Motion, Recharts, React Flow (workflow graphs) |
| State and tables | TanStack Query, TanStack Table, Zustand |
| Data | PostgreSQL on Neon, Drizzle ORM; PGlite (embedded Postgres) in development |
| Validation | Zod for every schema |
| Language | Deterministic rule compiler, chrono-node for dates; optional Gemini fallback |
| Security | jose (signed httpOnly sessions), Ed25519-signed Intent Passports |
| Testing | Vitest, Playwright, axe-core (accessibility) |
| Hosting | Vercel (serverless + daily cron) |

## 14. Known limitations

- The compiler is rule-based. Unfamiliar phrasings get a clarification or a refusal, never a guessed workflow.
- One commerce domain is implemented. HR, manufacturing and ERP would be new capability sets on the same engine.
- Planner optimality is claimed only within the modelled facts, registered capabilities and declared costs.
- Payments run against a sandbox gateway. A production system would integrate a real payment provider.
- The interaction study counts deliberate actions in this app's own UI. It is not a study with users.
- Roles are fixed to three demo accounts.
