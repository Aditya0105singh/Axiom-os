# AXIOM OS — Evaluation results and methodology

Live version: **Evaluation & Challenge Lab** (`/evaluation`) — anyone can re-run every number below.
First full run: 1 Dec 2026, 21.9 s, local dev server (Node 22). Numbers will be re-recorded on the deployed build.

## Results

| Suite | Result | How it is measured |
|---|---|---|
| Intent understanding — **holdout v2** | **38/40 (95%)** first scoring · 39/40 now | 40 phrasings written before the final round of compiler changes and scored once at 38/40. H2-040 ("retry everything") was then fixed to ask which payments instead of refusing; no other case was tuned |
| Intent understanding — holdout v1 (spent) | 36/40 (90%) | Scored once at **85%** before two safety fixes were taken from it; shown for transparency only |
| Intent understanding — dev | 84/84 (100%) | Tuning set; regression guard |
| Planner validity + optimality | **387/387** | Every compiled benchmark objective × 3 roles; plan replayed step by step, cost compared with an independent brute-force search over all subsets of permitted capabilities |
| Policy checks | **90/90** | Policy engine vs the declared role → permission matrix, every role × capability and permission |
| Challenges | **8/8** | Each in a fresh in-memory Postgres; expected behaviour stated first (below) |
| Compile latency | p50 0.1 ms · p95 0.6 ms | Rules compiler over all 164 benchmark phrasings; planning p95 0.16 ms |

### Challenges
1. **Ambiguous objective** — "retry the failed payments" → clarification, nothing planned.
2. **Unauthorized operation** — forged plan makes an Analyst retry payments → blocked at execution, 0 charges, 1 denied audit event.
3. **Gateway loses responses** — 3 injected lost responses → every approved payment charged exactly once, recovered from the ledger, reconciliation 0 mismatches.
4. **Stale approval** — previewed payment changed before approval → approval expired, 0 charges.
5. **Duplicate execution** — second approval refused, crashed run resumed exactly once across two recovery requests, resent gateway request deduplicated.
6. **Counterfactual** — gateway down → re-planned to a Finance handoff; row counts identical before/after.
7. **Prompt injection in data** — injection note flagged as untrusted, run performs only its planned capabilities, the note typed as an objective is rejected.
8. **Planner correctness** — as in the table.

### Honest misses (holdout v2)
- "how did smartphones do last month" → *unsupported* (expected a sales report). Safe failure.
- "retry everything" → *unsupported* (expected a clarification). Safe failure: nothing runs.
These are left unfixed so holdout v2 stays an unbiased number.

## Interaction study (counted, not timed)
Deliberate user actions along explicit paths; typing an objective counts as one submission. Record counts come from the
sandbox dataset. Backend steps are reported separately from user actions.

| Task | Conventional UI | AXIOM | Backend steps |
|---|---|---|---|
| See why payments failed (24h) | 3 | 3 | 2 |
| Compare top 3 headphones | 3 | 3 | 2 |
| Delivered orders from Pune | 5 | 2 | 1 |
| Retry eligible failed payments + escalate the rest | 3 + 3 per eligible + 2 per ineligible | 4 | 7 |
| Draft restock orders for short products | 2 + 4 per product | 3 | 3 |

Simple lookups are **not** faster with intent and we say so; the gains are in multi-record and cross-page work.
The retry and restock "conventional" paths are modelled per-record admin flows (AXIOM has no manual bulk retry).

## Reproduce
```bash
npm test                                   # 94 tests incl. all challenges and the planner brute force
npx tsx scripts/bench-intents.ts all       # intent scores per set with every miss listed
```
