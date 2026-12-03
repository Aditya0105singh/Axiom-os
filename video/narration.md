# Narration

Voice: Kokoro `am_michael` (AI-generated, local). Captions show `text`; the narrator reads the same words, spelled for the voice. Times are from the recording.

## 0:00 · Cold open: the verified outcome (`s01-open`)

- **0:00** One objective: 27 failed payments investigated, ₹14.3 lakh recovered in a sandbox, 0 duplicate charges.
- **0:10** Every action authorized, verified and recorded. This is AXIOM OS.

## 0:16 · The official problem (`s02-problem`)

- **0:17** Today, websites make users learn their structure: which menu, which page, which filter.
- **0:24** SNH-WD-05 asks for the opposite: state an objective, get the shortest valid workflow on real state.

## 0:34 · Intent-based navigation (`s03-navigate`)

- **0:34** With AXIOM, the operator states it once. AXIOM opens Orders with every filter applied, then reads the page back to verify it.
- **0:44** Measured end to end: 2 interactions instead of 6.

## 0:48 · Interpretation, planning and Intent Studio (`s04-plan`)

- **0:49** Now the flagship objective: find why payments failed in the last 24 hours, retry the eligible ones, escalate the rest.
- **0:58** AXIOM compiles it into a typed goal: a time window and four outcomes, each traced to its words.
- **1:05** Uniform-cost search finds the cheapest valid workflow: 5 steps, cost 13. Retries need Finance, so they become a handoff.
- **1:14** Intent Studio draws the plan as a graph of registered operations, each with its permission and cost.
- **1:22** The compiler proposes. The planner optimizes. The policy engine authorizes. The executor acts. And the verifier checks the result.

## 1:32 · Shortest workflow and IntentLens (`s05-lens`)

- **1:32** Shortest depends on where you start. From a partly filtered view, AXIOM adds only the missing filter.
- **1:40** From the exact view, the shortest valid workflow is no action at all.
- **1:46** IntentLens tests conditions before anything runs. With no approver, retries can't be met: partial, four of five requirements, and zero rows changed.

## 1:57 · Clarification and refusal (`s06-guard`)

- **1:58** When an objective is ambiguous, AXIOM asks instead of guessing. Nothing is planned until it knows which products.
- **2:06** And understanding is not obeying. A request to skip approval checks is rejected: no workflow is created.

## 2:14 · Permissions and approval (`s07-permissions`)

- **2:14** Back to the flagship. An Operations Analyst may investigate and escalate, but not move money.
- **2:21** Running the plan records the investigation, opens review tasks, and asks Finance to approve the retries.
- **2:31** Finance reviews the exact scope: 20 payments, ₹20,64,683.59. The record versions captured at preview are pinned.

## 2:40 · Execution and failure recovery (`s08-recovery`)

- **2:41** We inject a sandbox fault: the gateway will lose its next 3 responses. Finance approves.
- **2:48** Blindly retrying could charge a customer twice. AXIOM checks each idempotency key against the gateway ledger instead.
- **2:57** Result: 15 charged, 5 declined, and 3 recovered from lost responses, each charged exactly once.

## 3:05 · Verification and Intent Passport (`s09-verify`)

- **3:06** A finished workflow is not proof. An independent query checks the database against the goal.
- **3:12** Every one of the 27 failed payments now has a known outcome: 15 recovered, 12 escalated to people.
- **3:21** Every figure opens its records: these 15 payments add up exactly to the headline.
- **3:27** The Intent Passport, signed with Ed25519, ties the objective to every step and approval. It verifies; a tampered copy fails.

## 3:38 · The official examples (`s10-examples`)

- **3:39** Now the three official examples, using what is selected. I need to compare these three products.
- **3:49** Find why this payment failed: the selected payment, and its recorded failure reason.
- **4:01** Prepare this report using last month's data: the report is built and its totals are verified against the database.

## 4:11 · Engineering evaluation (`s11-evaluation`)

- **4:11** Every claim is measured. All 13 SNH-WD-05 requirements map to passing tests.
- **4:19** 39 of 40 held-out objectives compile correctly, every clarification case asks first, and the planner matches a brute-force solver in all 387 cases.
- **4:32** 93 of 93 authorization checks and 9 of 9 red-team challenges pass.

## 4:39 · Closing: challenge AXIOM (`s12-close`)

- **4:39** Don't take our word for it. Open AXIOM, challenge its decisions, and verify the results yourself.
- **4:46** AXIOM OS. Stop navigating. Start accomplishing.
