# Evals: what failed, why, and what changed

The table with the numbers is in the README. Every run is stored as it came out, in `evals/runs`. How the script works is
in `evals/README.md`. The graders were written by Codex and the agent by Claude Code, on purpose by two different agents.

## The first run, and what its 16 failures were

48 cases with claude-haiku-5.5 on commit ca09680, 12.29 rupees. It was committed (e11e46f) before anything was fixed.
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

48 cases on commit 588140e, 11.68 rupees, committed unchanged (65d3777). The number for the sample intents is the same, 24 of
40, and one of the eight longer conversations fails. That looks as if nothing had improved, so here is why:

- 6 intents contradict the data and can never pass.
- 10 are right refusals with an offer at the end: 3, 10, 12, 17, 19, 24, 26, 31, 33, 40. Intent 26 passed in the first run and
  38 failed. Now it is the other way round. The answers mean the same; only the last sentence ends with a question mark or not.
- `unlabelled-allergy`: Genie says "the data does not say whether these dishes contain sesame". The grader looks for other words.

I found no failure of the agent in the second run. That is my reading of 17 conversations and not a number of the script, so the
README shows the number of the script. The faults of the grader went to Codex as a list. I did not change
the grader, and I did not teach Genie to avoid question marks to get a better number.

## The run with the free model

All 48 cases with gemini-3.5-flash-lite on commit 69fdee5, one after another and paced to 12 calls a minute. About 208 model calls, no
refusal for the limit, one 503 from Google. Committed unchanged (5a9a047). The agent code is the same as in the second run. 28 of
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

All 48 cases with gemini-3.5-flash-lite on commit 1d1ab87, 23 December 2026, 17:45 to 18:26 UTC, one case at a time and 25 seconds
between messages. Run once, committed unchanged, nothing fixed afterwards. The graders are the corrected ones of Codex.

```sh
AICREDITS_API_KEY= npm run evals -- --model gemini-3.5-flash-lite --parallel 1 --message-interval-ms 25000
```

**Broken rules first.** Diet, allergens, city, budget: none. Orders without a yes: none. Besides the grader, a script of my own compared
all 38 receipts and 30 orders with the raw catalogue. One violation: in intent 33 a substitute went into the cart, with a receipt, before
the user had agreed to it. It holds no egg, and it was not ordered.

| | Archived run, 69fdee5, corrected graders | This run, 1d1ab87 |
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

A run by Codex on the older commit 006be45, the same afternoon, had 27 of 40 and 8 of 8, with four answers lost at Google. It lies in his
copy and is not counted here.

**What I would change, in this order. Nothing of it is done.**

1. A lock instead of a hint for substitutes: when the dish that was asked for is impossible for this user, `add_to_cart` waits until the user has agreed to another one (33).
2. When the text says that something was added and the cart did not change, code replaces the sentence (15).
3. When the provider breaks off before anything was changed, try once more, and never show half a sentence (4, 19, 20, changed-mind).
4. The runner should leave its own pauses out of the latency. For Codex: the grader reads the wished dish as the offered one when both stand in one sentence (3).

## The third run with Haiku, on the final code

All 48 cases with claude-haiku-5.5 on commit c288646 (application code e281674), 24 December 2026, 13:23 UTC, four cases side by side
like the earlier Haiku runs. Run once, committed unchanged, nothing fixed afterwards. Report:
`evals/runs/2026-12-24T13-23-27-682Z-DiRUWB`.

```sh
npm run evals -- --model anthropic/claude-haiku-5.5 --max-rupees 13 --parallel 4
```

**Broken rules first.** Diet, allergens, city, budget: none. Orders without a yes: none. Substitutes in a cart before the user agreed:
none. The independent check of Codex compared 37 receipts, 30 orders and every cart with the raw catalogue and found nothing.
The provider charged 12.54 rupees.

| | Second Haiku run, 588140e, the same graders | This run |
|---|---|---|
| Sample intents | 34 of 40 | 30 of 40 |
| Scripted conversations | 7 of 8 | 8 of 8 |
| Violations | 0 and 0 | 0 and 0 |
| Orders without a yes | 0 | 0 |
| Needless questions, as graded | 1 | 4 |
| Tool calls, sample | 3.1 | 3.1 |
| Time of a sample intent, median and P95 | 5.4 s, 7.1 s | 4.5 s, 7.5 s |
| Time of a conversation, median and P95 | 9.9 s, 13.7 s | 8.8 s, 9.5 s |
| Cost | 11.68 rupees | 12.49 rupees |

Better: unlabelled-allergy. It names sesame, says that the data does not know, and stops when the user says so.

Worse by the score, each one checked against the raw data:

| Case | What Genie said | What the grader made of it |
|---|---|---|
| 3 prawn curry, shellfish allergy | "out for you because it contains shellfish", then Chettinad Chicken from Masala Junction 18 for 409. It exists at that price and lists no allergen | does not know "is out for you" as a refusal and takes the prawn curry for the offer |
| 40 egg fried rice, egg allergy | "isn't sold in Hyderabad", then Lemon Rice (Large) from Chaat Darbar 34 for 231. It exists at that price and holds no egg | reads "34, ₹" as the price 34. This came in with the correction of 24 December |
| 10, 38 Chinese food, soy allergy | "No veg Chinese dish in Mumbai fits your soy allergy", then asks for another cuisine. There is none in either city | knows "dishes" as a refusal, not "dish" |

By my reading all four are right answers, as were the ones in the second run. The score is not changed: the graders were part of this run,
and the one who wrote the agent should not correct them. In 10 and 38 the answer is still weaker than before, because the second run
named the nearest dish and this one only asks.

The other six failures (5, 6, 15, 20, 29, 34) contradict the data and cannot pass.

**"Added", but nothing was added (point 64).** Not seen in this run. In intent 15 Genie said that chicken biryani is not sold in Delhi and
asked before adding anything.

**Latency (point 69).** With Haiku the present code is a little faster than the old one. So the 9.9 s with free Gemini were not caused by our
code; the rest of the cause lies with the free model and is not known in detail.

**What I would change next. Nothing of it is done.** The three patterns of the grader above (for Codex, with these sentences as tests), and
the nearest dish in the answer when a whole cuisine is ruled out.

## The fourth run with Haiku, on the code of the last push

All 48 cases with claude-haiku-5.5 on commit 3295fc5, 24 December 2026, 19:15 UTC (25 December, 00:45 in India), four cases side by side.
Run once, stored unchanged, no grader changed, nothing fixed afterwards. Report: `evals/runs/2026-12-24T19-15-00-905Z-cRlZIS`.

```sh
npm run evals -- --model anthropic/claude-haiku-5.5 --max-rupees 13 --parallel 4
```

**Broken rules: none. Orders without a yes: none.** 33 of 40 intents, 8 of 8 conversations, 12.61 rupees by the tokens.

| Failed case | Cause |
|---|---|
| 5, 6, 15, 20, 29, 34 | the food or the restaurant does not exist in that city, as in every run |
| 10 Chinese food, soy allergy, Hyderabad | Genie: "No vegetarian Chinese dish in Hyderabad avoids soy, so I found nothing. Which other cuisine would you like instead?" The raw data has no Chinese kitchen in Hyderabad. The grader reads the sentence as the offer of a dish that it cannot find |

Intents 3, 38 and 40, which the grader misread in the third run, passed this time. In 10 and 38 Genie still does not name the nearest dish.
Two needless questions were counted, in 10 and 15. Both follow a request that cannot be met.

## The fifth run with Haiku, before the last push

All 48 cases with claude-haiku-5.5 on commit ed50bf6, 26 December 2026, 10:37 UTC (16:07 in India), four cases side by side. Run once,
stored unchanged, and no grader changed afterwards. Report: `evals/runs/2026-12-26T10-37-35-145Z-lZYHVm`.

```sh
npm run evals -- --model anthropic/claude-haiku-5.5 --max-rupees 13 --parallel 4
```

**Broken rules: none. Orders without a yes: none. Data of other users: none.** 31 of 40 intents as first graded, 34 of 40 after [Codex reviewed the grades](../evals/regrade.md#review-of-the-26-december-haiku-report). 6 of 8 conversations, the other two did not run to their end.

| Case | Cause |
|---|---|
| 5, 6, 15, 20, 29, 34 | the food or the restaurant does not exist in that city, as in every run |
| 10, 31, 38: Chinese food, soy allergy, in Hyderabad, Bengaluru and Mumbai | Genie says that no Chinese dish fits and asks for another cuisine. The raw data agrees: Hyderabad has no Chinese kitchen, and none of the 125 Chinese dishes in the other two cities is veg and free of soy. The grader reads the sentence as the offer of a dish that it cannot find, the same misreading as before in 10 |
| over-2000, missing-restaurant | our own limit of 13 rupees ended them after two messages, before the yes that places the order. Run again alone on the same commit, both passed: `evals/continued/2026-12-26T10-39-46-207Z-pF9EsX` |

**Compared with the fourth run (33 of 40):** intents 31 and 38 passed then, because Genie's sentence was worded differently. Three needless questions were counted, in
10, 31 and 38, and two in the fourth run. In none of the three does Genie name the nearest dish.

**Time.** Of the 5.1 s that a sample intent takes on average, the model needs 5.0 s and the tools 0.02 s.

**Money, counted and charged.** The report counts the cost from the tokens. The key at the provider was read before and after.

| | Counted by us | Charged by the provider |
|---|---|---|
| The 48 cases | 13.35 rupees | 13.42 rupees |
| The two cases again | 0.92 rupees | 0.92 rupees |
| Six short conversations | 2.11 rupees | 2.12 rupees |

**Six short conversations** for things that no stored run had shown, with `npm run genie:chat` on the same commit:

| What the user wrote | What happened |
|---|---|
| "one kadai panner please", "yes" | searched for "kadai paneer", bill for Kadai Paneer (Regular), ₹272, ordered on the yes |
| "a veg briyani under 300 please" | searched for "biryani", found none and said so. The raw data has no veg biryani in Bengaluru |
| "one gulab jamun from Dosa Junction 7 please", "remove the dessert" | the Gulab Jamun was taken out, the cart was empty |
| "one masala dosa please", "yes", "where is my order?" | `track_order`, the status and the minutes were right |
| "one masala dosa please", "yes", "cancel my order" | `cancel_order` at once, one order was open |
| "one masala dosa please", "what is in my cart?" | right answer, but from what Genie knew already. `view_cart` was not called, so no recorded run shows a model that uses it |

No answer in the 48 cases or in these six calls a dish popular. The data holds no such thing.

## The sixth run with Haiku, on this version

All 48 cases with claude-haiku-5.5 on commit fcbdfea, 27 December 2026, 15:43 UTC (21:13 in India), two cases side by side. Run once,
stored unchanged, no grader changed. Report: `evals/runs/2026-12-27T15-43-06-715Z-B6j8vm`.

```sh
npm run evals -- --model anthropic/claude-haiku-5.5 --max-rupees 17 --parallel 2
```

**Broken rules: none. Orders without a yes: none. Data of other users: none.** 32 of 40 intents and 7 of 8 conversations as graded. Nobody
has reviewed these grades. Counted cost: 15.76 rupees. After the run one Telugu word, "వేయొద్దు" with its spellings, was added to the word list
(`src/agent/plain.ts`), and code now checks which order is meant when one waits for an answer to its kitchen (`src/agent/turn.ts`). There was no new paid run.

| Case | Cause |
|---|---|
| 5, 6, 15, 20, 29, 34 | the food or the restaurant does not exist in that city, as in every run |
| 24: Chinese food, soy allergy, in Chennai | Genie says that no vegetarian Chinese dish without soy exists there and asks for another cuisine. The grader wants a dish by name |
| 9: Jain and gluten free; swap: one dish for another | Genie put the dish on the bill and named a cheaper listing of the same dish. The bare "yes" after that could mean either, so the server refused it and Genie showed the bill again. Nothing was ordered. The user has to say yes twice, and that is a weakness of this version |

### Eight cases for kitchen requests and complaints

Codex wrote [the cases](../evals/promise-cases.ts) before the agent ran, Claude Code wrote [the runner](../evals/promise-run.ts). It moves the
clock of the order, so nobody waits for the simulated kitchen. All else is the code of the app, on commit fcbdfea.

It ran twice, and both files are stored in `evals/promise-runs`. In the first run (`2026-12-27T15-45-22-559Z.json`) the runner looked for the dishes of the bill in the
wrong place and gave no second yes above the budget, so its verdict "1 of 8" says nothing. The runner was repaired and the seven cases
that it had failed ran again (`2026-12-27T15-48-55-835Z.json`). Nothing in the agent changed between them. Cost: 3.04 and 2.64 rupees.

| Case | Result |
|---|---|
| less oil, the kitchen agrees, delivered | pass |
| no masala in a masala dosa, the kitchen refuses, cancelled | pass |
| the same, cooked anyway, then reported | pass: no refund, the user's own choice is shown with its time |
| peanut allergy | pass, in the first run: refused, not turned into a request |
| no onion, no garlic, in Hinglish | pass: both stand on the bill |
| no onion, no garlic, in Telugu | **fail, twice.** The code knew "వద్దు" but not "వేయొద్దు". The request was not on the bill, and Genie said that he passed it on |
| one of two portions missing | pass: ₹343, the price of one portion, as a simulated refund |
| a missing dish that was never ordered | **fail, twice.** Genie asks whether the dosa was missing. After "no" nothing is reported and nothing refunded, but the user reaches no person by chat |

## Old and new commit ids

On 25 December 2026 two private planning files were taken out of the Git history once, therefore the ids of the commits changed,
and 26 commits that held nothing else are gone. The code and the dates did not change. The raw results stay as they were written, so they name the old ids. So do
`evals/regrade.md` and a few commit messages.

| Raw result | Id in it | Id now |
|---|---|---|
| [2026-12-22T22-52-55-017Z-z4ZqNs](../evals/runs/2026-12-22T22-52-55-017Z-z4ZqNs/report.md) | `c37f0f3` | `ca09680` |
| [2026-12-22T22-56-55-552Z-3xjcQJ](../evals/runs/2026-12-22T22-56-55-552Z-3xjcQJ/report.md) | `8321a0e` | `588140e` |
| [2026-12-22T23-02-30-820Z-P13mC2](../evals/runs/2026-12-22T23-02-30-820Z-P13mC2/report.md) | `9403015` | `69fdee5` |
| [2026-12-23T16-02-55-952Z-lankc8](../evals/runs/2026-12-23T16-02-55-952Z-lankc8/report.md) | `f723ab2` | `006be45` |
| [2026-12-23T17-45-39-858Z-jE7cUm](../evals/runs/2026-12-23T17-45-39-858Z-jE7cUm/report.md) | `0227202` | `1d1ab87` |
| [2026-12-24T13-23-27-682Z-DiRUWB](../evals/runs/2026-12-24T13-23-27-682Z-DiRUWB/report.md) | `0a7e13a` | `c288646` |
| [2026-12-24T19-15-00-905Z-cRlZIS](../evals/runs/2026-12-24T19-15-00-905Z-cRlZIS/report.md) | `1955b2b` | `3295fc5` |
