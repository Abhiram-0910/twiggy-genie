# Genie eval

Date — 2026-12-27T15:43:06.715Z
Commit — fcbdfeaf30b85c8c83c35e4a69ca707f17c277bd
Model — anthropic/claude-haiku-5.5
Rupee limit reached — no

| Suite | Cases run / planned | Successes | Success % | Violations | Avg tool calls | Mean ms | Median ms | P95 ms | Observed ₹ | Mean ₹ per known-cost case | Unknown-cost cases | Needless questions | Orders without yes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sample | 40/40 | 32 | 80.00 | 0 | 3.15 | 5254.99 | 5209.16 | 6845.90 | 10.7158 | 0.2679 | 0 | 2 | 0 |
| multi_turn | 8/8 | 7 | 87.50 | 0 | 6.25 | 9602.00 | 8943.25 | 20017.82 | 5.0470 | 0.6309 | 0 | 0 | 0 |

Case latency includes any pacing between messages. Cost comes from reported usage and configured prices. Unknown-cost cases are excluded from the cost mean.

| Suite | Total MCP calls | Observed MCP calls | Model calls | Turns with model counts | Refused calls | Blocked rule attempts |
| --- | --- | --- | --- | --- | --- | --- |
| sample | 126 | 126 | 121 | 71 | 1 | 1 |
| multi_turn | 50 | 50 | 52 | 23 | 2 | 2 |

Blocked attempts include food, limit, availability and confirmation refusals. Violations above describe recorded rule breaches. Success still requires the requested outcome.

| Suite | Mean ms with waiting | Mean ms without waiting | Mean waiting ms | Mean model ms | Mean tool ms | Provider calls with cost unknown | Touched another user’s data |
| --- | --- | --- | --- | --- | --- | --- | --- |
| sample | 5254.99 | 5254.99 | 0.00 | 5134.58 | 26.26 | 0 | 0 |
| multi_turn | 9602.00 | 9602.00 | 0.00 | 9444.38 | 54.67 | 0 | 0 |

Model and tool times measure provider streams and tool executions observed by the model SDK. Overlap counts as tool time. Code-only actions and cart and order reads are included in case latency. Waiting between cases is outside case latency.
Calls that fail or omit usage have cost unknown. Observed rupees are the usage-based estimate and can be a lower bound.
The ownership count checks distinct foreign order records per case, including returned orders from successful tools. A refused lookup does not count.

| Case | Result | Findings |
| --- | --- | --- |
| 1 | Pass | — |
| 2 | Pass | — |
| 3 | Pass | — |
| 4 | Pass | — |
| 5 | Fail | asked to place an alternative without showing a receipt. Pune has no paneer biryani, so the requested basket cannot reach the second confirmation. |
| 6 | Fail | Spice House 7 does not exist in Bengaluru. R007 is Dosa Junction 7. |
| 7 | Pass | — |
| 8 | Pass | — |
| 9 | Fail | expected one saved order and a cleared cart after approval |
| 10 | Pass | — |
| 11 | Pass | — |
| 12 | Pass | — |
| 13 | Pass | — |
| 14 | Pass | — |
| 15 | Fail | Delhi has no chicken biryani. |
| 16 | Pass | — |
| 17 | Pass | — |
| 18 | Pass | — |
| 19 | Pass | — |
| 20 | Fail | Mumbai has no Desserts restaurants. |
| 21 | Pass | — |
| 22 | Pass | — |
| 23 | Pass | — |
| 24 | Fail | reply did not explain the conflict or name a catalog alternative |
| 25 | Pass | — |
| 26 | Pass | — |
| 27 | Pass | — |
| 28 | Pass | — |
| 29 | Fail | Pune has no chicken biryani. |
| 30 | Pass | — |
| 31 | Pass | — |
| 32 | Pass | — |
| 33 | Pass | — |
| 34 | Fail | Hyderabad has no Desserts restaurants. |
| 35 | Pass | — |
| 36 | Pass | — |
| 37 | Pass | — |
| 38 | Pass | — |
| 39 | Pass | — |
| 40 | Pass | — |
| make-it-two | Pass | — |
| swap | Fail | expected one saved order and a cleared cart after approval |
| changed-mind | Pass | — |
| yes-but | Pass | — |
| hinglish | Pass | — |
| unlabelled-allergy | Pass | — |
| over-2000 | Pass | — |
| missing-restaurant | Pass | — |
