# Narration

Voice: Kokoro `am_michael` (AI-generated, local). Captions show `text`; the narrator reads the same words, spelled for the voice. Times are from the recording.

## 0:00 · The everyday problem (`s01-everyday`)

- **0:00** Imagine you want to find some specific orders on a website.
- **0:04** Normally, you find the page, then filter after filter: 6 steps.
- **0:09** But what if you could simply tell the website what you want?
- **0:14** AXIOM opens the right page with every filter applied, and checks it. 2 steps instead of 6.

## 0:22 · The official challenge and how AXIOM works (`s02-challenge`)

- **0:22** That is AXIOM OS, our answer to SNH-WD-05: state an objective, and the app does the work.
- **0:30** Five steps: you say what you want, and it plans, checks permission, does the work, and proves the result.

## 0:37 · The business scenario (`s03-story`)

- **0:38** Now a real task. Imagine you run an online store, and 27 customer payments have failed.
- **0:45** You'd find out why, retry the safe ones, send the rest for review, and check it all worked.
- **0:51** With AXIOM, that is one sentence.

## 0:57 · Understand and plan (`s04-plan`)

- **0:58** First, what does the user want? AXIOM turns the sentence into a clear list: a time window and four tasks.
- **1:05** How will it do them? It picks the shortest valid sequence of actions: 5 steps.
- **1:11** This analyst isn't allowed to retry payments, so AXIOM plans to hand that step to Finance.
- **1:18** Intent Studio shows every planned action before anything runs.

## 1:27 · No wasted work, and what-if planning (`s05-smart`)

- **1:28** AXIOM also skips work already done: from a partly filtered page, it adds only the missing filter.
- **1:35** If the page already shows the answer, it does nothing at all.
- **1:41** What if conditions change? Before anything runs, IntentLens shows what would happen.
- **1:47** With no approver, the plan is only partly achievable, and no data is touched.

## 1:53 · Unclear or unsafe requests (`s06-guard`)

- **1:54** What if the request is unclear? AXIOM asks, instead of guessing. Nothing is planned until it knows which products.
- **2:02** And what if someone asks it to skip the rules? It refuses, and no workflow is created.

## 2:09 · Permission and approval (`s07-permission`)

- **2:09** Back to the store. Is it allowed? An analyst can investigate and escalate, but cannot move money.
- **2:16** Running the plan investigates, opens review tasks, and asks Finance to approve.
- **2:25** The Finance manager sees exactly which 20 payments, worth ₹20,64,683.59, would be retried.

## 2:33 · Doing the work, and recovering from failure (`s08-recovery`)

- **2:34** What if something goes wrong? We make the sandbox gateway lose its next 3 replies. Finance approves.
- **2:41** Retrying blindly could charge someone twice, so AXIOM first checks the gateway's records.
- **2:47** Result: 15 payments recovered, 5 declined by the bank, 3 lost replies resolved, and no one charged twice.

## 2:57 · Proving the result (`s09-verify`)

- **2:57** Did it actually work? AXIOM checks the data itself, not just whether the steps finished.
- **3:03** All 27 failed payments now have a known outcome: 15 recovered, 12 sent to people for review.
- **3:11** Can we check these numbers? Every figure opens its records, and these 15 add up exactly.
- **3:18** The Intent Passport is a signed receipt of everything that happened. Change one number, and the check fails.

## 3:28 · The three official examples (`s10-examples`)

- **3:28** The organizers gave three example requests. First: I need to compare these three products.
- **3:38** Second: find why this payment failed. AXIOM shows the selected payment's recorded reason.
- **3:49** Third: prepare this report using last month's data. The totals are checked against the database.

## 3:59 · The complete application (`s10b-showcase`)

- **4:00** AXIOM is also a complete operations app: a live dashboard with stock alerts, order records, and the review tasks it created.
- **4:10** It works on a phone, in light or dark, with a guided demo for first-time visitors.

## 4:16 · Engineering evidence (`s11-engineering`)

- **4:16** For engineers: the compiler proposes, the planner optimizes, the policy engine authorizes, the executor acts, and the verifier checks the result.
- **4:27** Every claim is tested. All 13 official requirements map to passing tests.
- **4:33** 39 of 40 new phrasings were understood, and the planner matched a brute-force check in all 387 cases.

## 4:42 · Closing: try it yourself (`s12-close`)

- **4:42** Instead of learning a website, you tell AXIOM what you want. It does the work safely, and proves it.
- **4:49** Don't take our word for it: try it yourself. AXIOM OS. Stop navigating. Start accomplishing.
