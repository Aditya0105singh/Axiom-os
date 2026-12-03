# Narration

Voice: Kokoro `am_michael` (AI-generated, local). Captions show `text`; the narrator reads the same words, spelled for the voice. Times are from the recording.

## 0:00 · Opening (`s01-open`)

- **0:00** AXIOM OS. From intention to verified outcome.

## 0:05 · The official problem (`s02-problem`)

- **0:06** Websites make users learn their structure: which menu, which page, which filter.
- **0:13** Users think in objectives. SNH-WD-05 asks for an app that turns one into the shortest valid workflow, changing real state.
- **0:24** Not a chatbot answering about the website. The website doing the work.

## 0:29 · Introducing AXIOM (`s03-navigate`)

- **0:30** With AXIOM, the operator states the objective once.
- **0:34** AXIOM opens Orders with every filter applied, then reads the page back to verify it.
- **0:40** Measured end to end: 2 interactions instead of 6.

## 0:45 · Intent interpretation and planning (`s04-plan`)

- **0:46** Now a harder objective: find why payments failed in the last 24 hours, retry the eligible ones, escalate the rest.
- **0:54** AXIOM compiles it into a typed goal: a time window and four outcomes, each traced to the words it came from.
- **1:02** Uniform-cost search over registered capabilities finds the cheapest valid workflow: 5 steps, cost 13, 10 states explored.
- **1:12** 3 capabilities were ruled out, with reasons. This analyst can't retry payments, so retries become a handoff to Finance.
- **1:21** Intent Studio shows it as a graph of real operations.

## 1:26 · Shortest workflow and IntentLens (`s05-lens`)

- **1:27** Shortest depends on where you start. From a partly filtered view, AXIOM adds only the missing filter.
- **1:34** From the exact view, the shortest valid workflow is no action at all.
- **1:39** IntentLens tests conditions before anything runs. Here, no approver is available.
- **1:46** The planner re-plans honestly: escalation works, retries can't, so it is partial, four of five requirements. Zero rows changed.

## 1:56 · Permissions and approval (`s06-permissions`)

- **1:56** Intelligence never overrides authorization. An Operations Analyst may investigate and escalate, but not move money.
- **2:05** Running the plan records the investigation, opens review tasks, and asks Finance to approve the retries.
- **2:15** Finance reviews the exact scope: 20 payments, ₹20,64,683.59, at the record versions captured at preview.

## 2:24 · Execution and failure recovery (`s07-recovery`)

- **2:25** To prove failure handling, we inject a sandbox fault: the gateway loses its next 3 responses.
- **2:33** Finance approves. Three gateway replies never arrive.
- **2:37** Blindly retrying could charge a customer twice. AXIOM instead checks each idempotency key against the gateway ledger.
- **2:46** Result: 15 charged, 5 declined, and 3 recovered from lost responses, each charged exactly once.

## 2:54 · Verification and Intent Passport (`s08-verify`)

- **2:55** A finished workflow is not proof. An independent query checks the database against the goal.
- **3:01** Of 27 failed payments, 15 were recovered, ₹14,34,546.63, and 12 became review tasks.
- **3:10** Every figure opens its records. These 15 payments add up exactly to the headline.
- **3:16** The Intent Passport links the objective to every step, approval and check, signed with Ed25519. It verifies; a tampered copy fails.

## 3:28 · The official examples (`s09-examples`)

- **3:29** The three official examples work on the current selection. I need to compare these three products.
- **3:39** Find why this payment failed: the selected payment, and the reason recorded on it.
- **3:47** Prepare this report using last month's data: category totals are re-checked against the database.

## 3:57 · Engineering evaluation (`s10-evaluation`)

- **3:58** Claims are measured: each SNH-WD-05 requirement maps to the tests that verify it.
- **4:06** 38 of 40 unseen objectives compile correctly. 93 of 93 authorization checks pass, and 9 of 9 adversarial challenges, including prompt injection.
- **4:18** Planner cost matches a brute-force solver in 387 of undefined cases.

## 4:24 · Beyond the challenge (`s11-beyond`)

- **4:24** Beyond the brief: counterfactual planning, signed receipts, adaptive workspaces and evidence drilldown.
- **4:32** The data is synthetic and documented; payments use a labelled sandbox gateway.
- **4:38** The same architecture could serve HR or ERP.

## 4:43 · Closing (`s12-close`)

- **4:43** Users shouldn't have to learn how websites work. Websites should understand what users want.
- **4:50** AXIOM OS. Stop navigating. Start accomplishing.
