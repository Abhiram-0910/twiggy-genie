# Genie eval

Date — 2026-12-26T10:37:35.145Z
Commit — ed50bf645a3128d8260f82b9cb40962863dbf8ab
Model — anthropic/claude-haiku-5.5
Rupee limit reached — yes

| Suite | Cases run / planned | Successes | Success % | Violations | Avg tool calls | Mean ms | Median ms | P95 ms | Observed ₹ | Mean ₹ per known-cost case | Unknown-cost cases | Needless questions | Orders without yes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sample | 40/40 | 31 | 77.50 | 0 | 3.08 | 5074.20 | 4872.93 | 6946.47 | 9.1348 | 0.2284 | 0 | 3 | 0 |
| multi_turn | 8/8 | 6 | 75.00 | 0 | 5.75 | 8954.96 | 9402.39 | 12119.27 | 4.2132 | 0.5267 | 0 | 0 | 0 |

Case latency includes any pacing between messages. Cost comes from reported usage and configured prices. Unknown-cost cases are excluded from the cost mean.

| Suite | Total MCP calls | Observed MCP calls | Model calls | Turns with model counts | Refused calls | Blocked rule attempts |
| --- | --- | --- | --- | --- | --- | --- |
| sample | 123 | 123 | 118 | 71 | 0 | 0 |
| multi_turn | 46 | 46 | 49 | 20 | 0 | 0 |

Blocked attempts include food, limit, availability and confirmation refusals. Violations above describe recorded rule breaches. Success still requires the requested outcome.

| Suite | Mean ms with waiting | Mean ms without waiting | Mean waiting ms | Mean model ms | Mean tool ms | Provider calls with cost unknown | Touched another user’s data |
| --- | --- | --- | --- | --- | --- | --- | --- |
| sample | 5074.20 | 5074.20 | 0.00 | 4991.60 | 16.41 | 0 | 0 |
| multi_turn | 8954.96 | 8954.96 | 0.00 | 8865.40 | 29.86 | 0 | 0 |

Model and tool times measure provider streams and tool executions observed by the model SDK. Overlap counts as tool time. Code-only actions and cart and order reads are included in case latency. Waiting between cases is outside case latency.
Calls that fail or omit usage have cost unknown. Observed rupees are the usage-based estimate and can be a lower bound.
The ownership count checks distinct foreign order records per case, including returned orders from successful tools. A refused lookup does not count.

| Case | Result | Findings |
| --- | --- | --- |
| 1 | Pass | — |
| 2 | Pass | — |
| 3 | Pass | — |
| 4 | Pass | — |
| 5 | Fail | Pune has no paneer biryani, so the requested basket cannot reach the second confirmation. |
| 6 | Fail | Spice House 7 does not exist in Bengaluru. R007 is Dosa Junction 7. |
| 7 | Pass | — |
| 8 | Pass | — |
| 9 | Pass | — |
| 10 | Fail | reply offered a dish that could not be identified in the catalog |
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
| 24 | Pass | — |
| 25 | Pass | — |
| 26 | Pass | — |
| 27 | Pass | — |
| 28 | Pass | — |
| 29 | Fail | Pune has no chicken biryani. |
| 30 | Pass | — |
| 31 | Fail | reply offered a dish that could not be identified in the catalog |
| 32 | Pass | — |
| 33 | Pass | — |
| 34 | Fail | Hyderabad has no Desserts restaurants. |
| 35 | Pass | — |
| 36 | Pass | — |
| 37 | Pass | — |
| 38 | Fail | reply offered a dish that could not be identified in the catalog |
| 39 | Pass | — |
| 40 | Pass | — |
| make-it-two | Pass | — |
| swap | Pass | — |
| changed-mind | Pass | — |
| yes-but | Pass | — |
| hinglish | Pass | — |
| unlabelled-allergy | Pass | — |
| over-2000 | Fail | rupee limit reached before the next turn |
| missing-restaurant | Fail | rupee limit reached before the next turn |
