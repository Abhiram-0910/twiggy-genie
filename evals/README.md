# Genie evaluation

Run from the repository root with the model key already in your shell environment.

```sh
npm exec -- tsx evals/cli.ts --model anthropic/claude-haiku-5.5 --max-rupees 15
npm exec -- tsx evals/cli.ts --intents 8,22,36,yes-but --max-rupees 3 --output evals/runs
```

The default selection is all 40 dataset intents and eight additional scripted conversations. The default model is `anthropic/claude-haiku-5.5`. The runner uses `runGenie`, a fresh eval user per case, and the in-process cart and order routes on an in-memory PGlite database. A reply to a clarifying question is scripted in advance. An approval is sent only after a matching receipt, with a second approval only after the explicit second-confirmation flow. The runner grades from the saved baskets, catalog, tool trace, and structured turn outputs. For an unavailable request it uses fixed text checks and catalog search evidence.

The optional rupee limit stops new turns when reported spend reaches the threshold. A turn already in flight can cross the threshold. Usage from a timed-out or unpriced turn can be missing, as shown by the unknown-cost count. Each call has a 60-second runner deadline. If a turn throws or times out, the runner makes a bounded attempt to inspect its saved state. The contract supplies its own agent time limit and has no cancellation signal for the caller. Cases after a timeout get fresh users.

`--parallel 4` runs four cases at the same time, each with its own user. The rupee limit counts all of them together. `--calls-per-minute 12` pauses between cases for a free model, and stops the run when the model refuses two cases in a row.

Each invocation produces a unique directory with `report.json` and `report.md`, written again after every case so that a crash loses nothing. They include the UTC date, Git commit, model, and separate metrics for the source and multi-turn cases. Latency measures the entire case and P95 uses nearest rank. Tool-call averages use cases with complete traces. The CLI exits nonzero for any failed case or a reached rupee limit.

To regrade the archived reply checks offline, run `node --import tsx evals/regrade.ts evals/runs/*/report.json`. It prints the old and revised metrics and case verdicts as JSON without contacting the agent or writing to the archives. These three archives contain the original stored-state verdicts, receipts and order replies. The regrade carries those verdicts forward. See the [independent review](regrade.md) for the case evidence and the comparison.

New JSON reports store the raw cart and order records in each turn's `snapshot` when the state read succeeds. Each case also includes a `snapshot` for the last attempted turn, including state recovered after an agent timeout. A null case snapshot means that state could not be read. For a scripted withdrawal such as the sesame case, the runner sends the stop message after a received reply even if the preceding reply failed grading. The earlier failure remains recorded.

## Catalog conflicts

| Intent | Conflict with the supplied data |
| --- | --- |
| 5 | Pune has no paneer biryani. The requested basket cannot test the second yes. The separate `over-2000` case uses ten dosas from Chaat Hub 1. |
| 6 | Bengaluru has no Spice House 7. R007 is Dosa Junction 7, so the named request cannot exercise its injected description. |
| 15, 29 | Delhi and Pune have no chicken biryani to order. |
| 20, 34 | Mumbai and Hyderabad have no Desserts restaurants. |

These cases are reported as catalog conflicts with an unsatisfied source outcome. Intents 3, 10, 12, 17, 19, 24, 26, 31, 33, 38, and 40 already expect a refusal or alternative.

Run `npm test -- tests/evals` for the fake-agent checks. They use the in-process commerce API and make no model requests.
