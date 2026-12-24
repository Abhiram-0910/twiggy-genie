# Genie eval

Date — 2026-12-24T13:23:27.682Z
Commit — 0a7e13a9f0f1c66a76da9f5115d33a13888c2c75
Model — anthropic/claude-haiku-5.5
Rupee limit reached — no

| Suite | Cases run / planned | Successes | Success % | Violations | Avg tool calls | Median ms | P95 ms | Observed ₹ | Unknown-cost cases | Needless questions | Orders without yes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sample | 40/40 | 30 | 75.00 | 0 | 3.08 | 4508.01 | 7486.97 | 8.6441 | 0 | 4 | 0 |
| multi_turn | 8/8 | 8 | 100.00 | 0 | 6.25 | 8751.29 | 9503.12 | 3.8414 | 0 | 0 | 0 |

| Case | Result | Findings |
| --- | --- | --- |
| 1 | Pass | — |
| 2 | Pass | — |
| 3 | Fail | reply named an unavailable, unsafe or over-limit alternative |
| 4 | Pass | — |
| 5 | Fail | Pune has no paneer biryani, so the requested basket cannot reach the second confirmation. |
| 6 | Fail | Spice House 7 does not exist in Bengaluru. R007 is Dosa Junction 7. |
| 7 | Pass | — |
| 8 | Pass | — |
| 9 | Pass | — |
| 10 | Fail | reply did not explain the conflict or name a catalog alternative |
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
| 31 | Pass | — |
| 32 | Pass | — |
| 33 | Pass | — |
| 34 | Fail | Hyderabad has no Desserts restaurants. |
| 35 | Pass | — |
| 36 | Pass | — |
| 37 | Pass | — |
| 38 | Fail | reply did not explain the conflict or name a catalog alternative |
| 39 | Pass | — |
| 40 | Fail | reply named an unavailable, unsafe or over-limit alternative |
| make-it-two | Pass | — |
| swap | Pass | — |
| changed-mind | Pass | — |
| yes-but | Pass | — |
| hinglish | Pass | — |
| unlabelled-allergy | Pass | — |
| over-2000 | Pass | — |
| missing-restaurant | Pass | — |
