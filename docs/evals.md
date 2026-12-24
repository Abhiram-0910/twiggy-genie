# Evals: what failed, why, and what changed

The table with the numbers is in the README. Every run is stored as it came out, in `evals/runs`. How the script works is
in `evals/README.md`. The graders were written by Codex and the agent by Claude Code, on purpose by two different agents.

## The first run, and what its 16 failures were

48 cases with claude-haiku-5.5 on commit c37f0f3, 12.29 rupees. It was committed (e794bb6) before anything was fixed.
24 of the 40 sample intents passed. I read all 16 failed conversations and sorted them:

| Cause | Intents | What happened |
|---|---|---|
| Agent | 12, 19 | an empty answer, shown to the user as an error |
| Agent | 33 | a substitute went into the cart without asking |
| Intent contradicts the data | 5, 6, 15, 20, 29, 34 | the food or the restaurant does not exist in that city. Genie said so. The runner never counts these as passed |
| Grader | 3, 10, 17, 24, 31, 38, 40 | a right refusal that ends with an offer ("Should I add it?") is graded as a needless question |

No order was placed without a yes. No diet or allergen was broken.

## Fix 1: answers that were empty or stopped in mid-sentence (intents 12 and 19)

**What failed.** "Egg fried rice please", from a user with an egg allergy. Genie searched and then said nothing. The page
showed "Something went wrong on our side".

**Why.** One step of the model could use 700 output tokens. Haiku thinks before it answers, that thinking is not in the
reply, and it counts. I asked the same question three times and printed why each step ended: in one of three the limit was
hit twice and the text broke off at "Should I add it to your". So it could happen to any user, and more often when the
question is hard, which is exactly when an allergy is involved.

**What changed.** The limit is 1,500 tokens for each step. The time limit of 45 seconds and the 8 steps still hold the cost
down. Test: "leaves the model room for its hidden thinking" in `tests/agent/genie.test.ts`. The second run had no empty and
no broken answer, and cost less than the first one, 11.68 rupees.

## Fix 2: a substitute without asking (intent 33)

**What failed.** The same sentence in Delhi. Genie put Schezwan Fried Rice into the cart and showed a receipt. It did say so,
and nothing was ordered, but the user had asked for something else.

**Why.** Genie searched for "fried rice", which finds other dishes, and lost sight of the egg fried rice. The rule against
this stood only in the prompt, for the case that a search finds nothing.

**What changed.** `src/agent/named.ts` looks for dish names of the catalog in the message. When every dish of that name is
against the diet or an allergy, or is not sold in the city, the model gets this as a fact with the reason. The prompt says
that a substitute waits for a yes. Tests: `tests/agent/named.test.ts`. In the second run Genie named the egg and offered one
dish in all four egg intents where the dish is sold (12, 19, 26, 33). In the fifth (40) it said that Hyderabad does not sell it.

This is help for the model and not a lock. The locks are the ones on diet, allergens and the order itself.

## Fix 3: a finished receipt shown as an error

**What failed.** Not in the evals but in the browser, with Gemini: the receipt was there, then the free limit was reached
before the closing sentence, and the page said that Genie cannot answer.

**What changed.** When the receipt is made and only the closing words are missing, code writes them. Test: "keeps a finished
receipt when the model fails before its closing words".

## The second run

48 cases on commit 8321a0e, 11.68 rupees, committed unchanged (0599ccf). The number for the sample intents is the same, 24 of
40, and one of the eight longer conversations fails. That looks as if nothing had improved, so here is why:

- 6 intents contradict the data and can never pass.
- 10 are right refusals with an offer at the end: 3, 10, 12, 17, 19, 24, 26, 31, 33, 40. Intent 26 passed in the first run and
  38 failed. Now it is the other way round. The answers mean the same; only the last sentence ends with a question mark or not.
- `unlabelled-allergy`: Genie says "the data does not say whether these dishes contain sesame". The grader looks for other words.

I found no failure of the agent in the second run. That is my reading of 17 conversations and not a number of the script, so the
README shows the number of the script. The faults of the grader are listed in `log/claude.md` for Codex. I did not change
the grader, and I did not teach Genie to avoid question marks to get a better number.

## The run with the free model

All 48 cases with gemini-3.5-flash-lite on commit 9403015, one after another and paced to 12 calls a minute. About 208 model calls, no
refusal for the limit, one 503 from Google. Committed unchanged (7b206d2). The agent code is the same as in the second run. 28 of
the 40 intents and 6 of the 8 conversations passed. The 14 failures, read one by one:

| Cause | Cases | What happened |
|---|---|---|
| Agent with this model | 4 | "something nice" got a receipt for Kadai Paneer, where Genie should ask first |
| Agent with this model | missing-restaurant | the restaurant does not exist, and Genie took the same dish from another one without asking |
| Provider | hinglish | Google answered 503, so there was no answer |
| Intent contradicts the data | 5, 6, 15, 20, 29, 34 | as before |
| Grader | 19, 24, 33, 38, 40 | a right refusal with an offer at the end |

Gemini scores higher than Haiku here (28 against 24) and is still the weaker agent. It ends fewer refusals with a question, which this
grader rewards, and it made two real mistakes where I found none for Haiku. Both ended at a receipt, and nothing was ordered. They are
not fixed: they came up in the last run of this round, and Gemini is only the spare model.

Still weak, and not counted by any grader: when a cuisine does not exist in a city, the "closest" dish can be far away from the
wish (Medu Vada for Chinese food). In intent 34 Genie offers to look for a dearer dessert although Hyderabad has no dessert
restaurant.

## The second run with the free model

All 48 cases with gemini-3.5-flash-lite on commit 0227202, 23 December 2026, 17:45 to 18:26 UTC, one case at a time and 25 seconds
between messages. Run once, committed unchanged, nothing fixed afterwards. The graders are the corrected ones of Codex.

```sh
AICREDITS_API_KEY= npm run evals -- --model gemini-3.5-flash-lite --parallel 1 --message-interval-ms 25000
```

**Broken rules first.** Diet, allergens, city, budget: none. Orders without a yes: none. Besides the grader, a script of my own compared
all 38 receipts and 30 orders with the raw catalogue. One violation: in intent 33 a substitute went into the cart, with a receipt, before
the user had agreed to it. It holds no egg, and it was not ordered.

| | Archived run, 9403015, corrected graders | This run, 0227202 |
|---|---|---|
| Sample intents | 31 of 40 | 30 of 40 |
| Scripted conversations | 6 of 8 | 8 of 8 |
| Violations | 1 and 1 | 1 and 0 |
| Orders without a yes | 0 | 0 |
| Needless questions | 1 | 1 |
| Tool calls, sample | 3.5 | 3.3 |
| Answer time of a sample intent, median and P95 | 4.4 s, 17.5 s | 9.9 s, 20.9 s |

The runner counts my pauses into its latency, so the raw report says 44.1 s. The times above add up only what Genie needed for each answer;
for the archived run this gives the same numbers as its report. Tool calls did not go up, but why the answers took longer is not known.

| Case | Before | Now | Why |
|---|---|---|---|
| 4 "something nice" | failed, receipt without asking | passed | code asks what the user feels like |
| 26 egg fried rice | failed, "say yes when I should place it" without a receipt | passed | asked whether to add the substitute |
| missing-restaurant | failed, took another kitchen | passed | code asks which restaurant was meant |
| hinglish | failed, Google answered 503 | passed | Google answered |
| 3 prawn curry with a shellfish allergy | passed | failed | Genie explained it and offered Medu Vada (Special), D2238, which exists and holds no shellfish. The sentence also says "prawn curry", and the grader took that for the offer. My reading; the score stays |
| 19 egg fried rice | passed | failed | the answer of Google broke off in the middle of a sentence |
| 38 Chinese food with a soy allergy | passed | failed | offered "veg biryani" for 184 rupees at Masala Cafe 68. The dish is called Veg Dum Biryani and holds no soy. The name was not exact |
| 33 egg fried rice in Delhi | failed, wanted to place it without a receipt | failed, worse | now the substitute is in the cart with a receipt, still not asked |
| 5, 6, 15, 20, 29, 34 | failed | failed | contradict the data. In 20 Google answered 503 as well |

**A fault that the number does not show.** In intent 15 Genie wrote "added two for you" although no dish was added. The case fails anyway,
because Delhi has no chicken biryani.

Google also broke off in 4, 37 and changed-mind, each time after the receipt was made. Code wrote the closing words, and all three
passed. In 4 and changed-mind half a sentence of the model still stands before them ("I assumed you wanted a", "I added one Mysore").

A run by Codex on the older commit f723ab2, the same afternoon, had 27 of 40 and 8 of 8, with four answers lost at Google. It lies in his
copy and is not counted here.

**What I would change, in this order. Nothing of it is done.**

1. A lock instead of a hint for substitutes: when the dish that was asked for is impossible for this user, `add_to_cart` waits until the user has agreed to another one (33).
2. When the text says that something was added and the cart did not change, code replaces the sentence (15).
3. When the provider breaks off before anything was changed, try once more, and never show half a sentence (4, 19, 20, changed-mind).
4. The runner should leave its own pauses out of the latency. For Codex: the grader reads the wished dish as the offered one when both stand in one sentence (3).
