# Twiggy Genie

Order food by chat, in Twiggy's own web chat or from any AI assistant that speaks MCP. Before every order you see a receipt made
by code: diet, allergens, budget, opening and arrival time, each with the data it rests on. Nothing is ordered without your yes.

Live: https://twiggy-genie-abhiram.vercel.app ("Try as guest" needs no account). The MCP endpoint is `/mcp`.

## Run it

```
npm install
npm run dev        # http://localhost:3000, database in memory, no key needed
npm test
```

The chat needs one model key as an environment variable, either `AICREDITS_API_KEY` or `GEMINI_API_KEY`. Search, cart, orders and
`/mcp` work without a model.

## A test token for /mcp

```
curl -X POST https://twiggy-genie-abhiram.vercel.app/api/eval/token -H 'content-type: application/json' \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

The answer is `{"token":"..."}`. Send it to `/mcp` as `Authorization: Bearer <token>`.

## Evals

All 40 sample intents and 8 longer conversations of our own, end to end: a new user each, the real agent, the real tools, and a check of
the saved cart and order. The second yes is part of it.

<!-- table -->

| Date (UTC) | Commit | Model | Cases | Run | Task success | Violations | Orders without yes | Tool calls, average | Time per case, median / P95 | Cost |
|---|---|---|---|---|---|---|---|---|---|---|
| 2026-12-22 22:52 | `c37f0f3` | claude-haiku-5.5 | 40 intents | 40 of 40 | 24 (60%), of 34 possible | 1 | 0 | 3.2 | 5.7 s / 8.8 s | ₹8.61 |
| 2026-12-22 22:52 | `c37f0f3` | claude-haiku-5.5 | 8 conversations | 8 of 8 | 8 (100%) | 0 | 0 | 6.3 | 9.8 s / 13.3 s | ₹3.68 |
| 2026-12-22 22:56 | `8321a0e` | claude-haiku-5.5 | 40 intents | 40 of 40 | 24 (60%), of 34 possible | 0 | 0 | 3.1 | 5.4 s / 7.1 s | ₹8.26 |
| 2026-12-22 22:56 | `8321a0e` | claude-haiku-5.5 | 8 conversations | 8 of 8 | 7 (88%) | 0 | 0 | 6.1 | 9.9 s / 13.7 s | ₹3.42 |
| 2026-12-22 23:02 | `9403015` | gemini-3.5-flash-lite | 40 intents | 40 of 40 | 28 (70%), of 34 possible | 1 | 0 | 3.5 | 4.4 s / 17.5 s | free |
| 2026-12-22 23:02 | `9403015` | gemini-3.5-flash-lite | 8 conversations | 8 of 8 | 6 (75%) | 1 | 0 | 4.6 | 29.7 s / 43.6 s | free |

<!-- /table -->

- 6 of the 40 intents (5, 6, 15, 20, 29, 34) ask for something that the dataset does not have, for example chicken biryani in Delhi. The
  script never counts them as passed.
- The grader also fails a right refusal that ends with an offer ("Should I add it?"). That is a known fault of the grader, and the
  numbers above are left as the script gave them.
- gemini-3.5-flash-lite is the spare model. It scores higher but made two real mistakes (it did not ask when it should have); in the
  second Haiku run we found none by reading. One of its cases failed because Google answered 503.
- What failed, why, and what we changed: [docs/evals.md](docs/evals.md). Raw results of every run: [evals/runs](evals/runs).

```
npm run evals -- --model anthropic/claude-haiku-5.5 --max-rupees 28 --parallel 4
npm run evals -- --model gemini-3.5-flash-lite --calls-per-minute 12
```
