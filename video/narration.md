# Narration

Voice: Kokoro `am_michael` (AI-generated, local). Captions show `text`; the narrator reads the same words, spelled for the voice. Times are from the recording.

## 0:00 · The everyday problem (`s01-everyday`)

- **0:00** Imagine you want to find some specific orders on a website.
- **0:04** Normally, you find the page, then filter after filter: 6 steps.
- **0:09** But what if you could simply tell the website what you want?
- **0:14** AXIOM opens the right page with every filter applied, and checks it. 2 steps instead of 6.

## 0:21 · The official challenge and how AXIOM works (`s02-challenge`)

- **0:22** That is AXIOM OS, our answer to SNH-WD-05: state an objective, and the app does the work on real data.
- **0:31** It works in five steps: you say what you want, it plans the steps, checks what you are allowed to do, does the work, and proves the result.

## 0:40 · The business scenario (`s03-story`)

- **0:41** Now a real task. Imagine you run an online store, and 27 customer payments have failed.
- **0:48** You'd find out why, retry the safe ones, send the rest for review, and check it all worked.
- **0:55** With AXIOM, that is one sentence.

## 1:01 · Understand and plan (`s04-plan`)

- **1:01** First, what does the user want? AXIOM turns the sentence into a clear list: a time window and four tasks.
- **1:09** How will it do them? It picks the most efficient valid sequence of actions, using uniform-cost search: 5 steps.
- **1:17** This analyst isn't allowed to retry payments, so AXIOM plans to hand that step to Finance.
- **1:24** Intent Studio shows every planned action before anything runs.

## 1:35 · No wasted work, and what-if planning (`s05-smart`)

- **1:35** AXIOM also skips work already done: from a partly filtered page, it adds only the missing filter.
- **1:43** If the page already shows the answer, it does nothing at all.
- **1:49** What if conditions change? Before anything runs, IntentLens shows what would happen.
- **1:55** With no approver, the retries can't happen: the plan is only partly achievable, and no data is touched.

## 2:03 · Unclear or unsafe requests (`s06-guard`)

- **2:03** What if the request is unclear? AXIOM asks, instead of guessing. Nothing is planned until it knows which products.
- **2:11** And what if someone asks it to skip the rules? It refuses, and no workflow is created.

## 2:19 · Permission and approval (`s07-permission`)

- **2:19** Back to the store. Is it allowed? An analyst can investigate and escalate, but cannot move money.
- **2:26** Running the plan investigates, opens review tasks, and asks Finance to approve.
- **2:35** The Finance manager sees exactly which 20 payments, worth ₹20,64,683.59, would be retried.

## 2:44 · Doing the work, and recovering from failure (`s08-recovery`)

- **2:44** What if something goes wrong? We make the sandbox gateway lose its next 3 replies. Finance approves.
- **2:52** Retrying blindly could charge someone twice, so AXIOM checks the gateway's records to see what really happened.
- **3:00** Result: 15 payments recovered, 5 declined by the bank, 3 lost replies resolved, and no one charged twice.

## 3:09 · Proving the result (`s09-verify`)

- **3:09** Did it actually work? AXIOM checks the data itself, not just whether the steps finished.
- **3:15** All 27 failed payments now have a known outcome: 15 recovered, 12 sent to people for review.
- **3:23** Can we check these numbers? Every figure opens its records, and these 15 add up exactly.
- **3:30** The Intent Passport is a signed receipt of everything that happened. Change one number, and the check fails.

## 3:41 · The three official examples (`s10-examples`)

- **3:41** The organizers gave three example requests. First: I need to compare these three products.
- **3:52** Second: find why this payment failed. AXIOM uses the selected payment and shows its recorded reason.
- **4:03** Third: prepare this report using last month's data. The totals are checked against the database.

## 4:12 · Engineering evidence (`s11-engineering`)

- **4:13** For engineers: the compiler proposes, the planner optimizes, the policy engine authorizes, the executor acts, and the verifier checks the result.
- **4:23** Every claim is tested. All 13 official requirements map to passing tests.
- **4:29** 39 of 40 new phrasings were understood, and the planner matched a brute-force check in all 387 cases.

## 4:39 · Closing: try it yourself (`s12-close`)

- **4:40** So instead of learning how a website works, you tell AXIOM what you want. It does the work safely, and proves it.
- **4:47** Don't take our word for it: try it yourself. AXIOM OS. Stop navigating. Start accomplishing.
