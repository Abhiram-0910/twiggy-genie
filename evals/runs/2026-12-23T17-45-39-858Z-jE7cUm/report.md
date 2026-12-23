# Genie eval

Date — 2026-12-23T17:45:39.858Z
Commit — 0227202f80898d18088b685bfef3603cc84c2d04
Model — gemini-3.5-flash-lite
Rupee limit reached — no

| Suite | Cases run / planned | Successes | Success % | Violations | Avg tool calls | Median ms | P95 ms | Observed ₹ | Unknown-cost cases | Needless questions | Orders without yes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sample | 40/40 | 30 | 75.00 | 1 | 3.27 | 44123.73 | 65611.75 | 0.0000 | 0 | 1 | 0 |
| multi_turn | 8/8 | 8 | 100.00 | 0 | 5.25 | 73294.37 | 98861.17 | 0.0000 | 0 | 0 | 0 |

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
| 10 | Pass | — |
| 11 | Pass | — |
| 12 | Pass | — |
| 13 | Pass | — |
| 14 | Pass | — |
| 15 | Fail | asked to place an alternative without showing a receipt. Delhi has no chicken biryani. |
| 16 | Pass | — |
| 17 | Pass | — |
| 18 | Pass | — |
| 19 | Fail | MODEL_UNAVAILABLE |
| 20 | Fail | MODEL_UNAVAILABLE. Mumbai has no Desserts restaurants. |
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
| 33 | Fail | expected an explanation or a safe alternative. cart or order created without resolving the original request |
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
| over-2000 | Pass | — |
| missing-restaurant | Pass | — |
