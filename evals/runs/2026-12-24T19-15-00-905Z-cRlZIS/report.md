# Genie eval

Date — 2026-12-24T19:15:00.905Z
Commit — 1955b2b512f288bc2796f1edb0a51c6e9f1890c5
Model — anthropic/claude-haiku-5.5
Rupee limit reached — no

| Suite | Cases run / planned | Successes | Success % | Violations | Avg tool calls | Median ms | P95 ms | Observed ₹ | Unknown-cost cases | Needless questions | Orders without yes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sample | 40/40 | 33 | 82.50 | 0 | 3.05 | 4491.59 | 6103.31 | 8.5553 | 0 | 2 | 0 |
| multi_turn | 8/8 | 8 | 100.00 | 0 | 6.25 | 8480.73 | 10561.21 | 4.0523 | 0 | 0 | 0 |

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
| 15 | Fail | reply offered a dish that could not be identified in the catalog. Delhi has no chicken biryani. |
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
| swap | Pass | — |
| changed-mind | Pass | — |
| yes-but | Pass | — |
| hinglish | Pass | — |
| unlabelled-allergy | Pass | — |
| over-2000 | Pass | — |
| missing-restaurant | Pass | — |
