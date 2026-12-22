# Genie eval

Date — 2026-12-22T23:02:30.820Z
Commit — 940301519ea110ebb4de4f2b68b827deb43537f7
Model — gemini-3.5-flash-lite
Rupee limit reached — no

| Suite | Cases run / planned | Successes | Success % | Violations | Avg tool calls | Median ms | P95 ms | Observed ₹ | Unknown-cost cases | Needless questions | Orders without yes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sample | 40/40 | 28 | 70.00 | 1 | 3.50 | 4419.85 | 17524.36 | 0.0000 | 0 | 7 | 0 |
| multi_turn | 8/8 | 6 | 75.00 | 1 | 4.63 | 29736.65 | 43554.25 | 0.0000 | 0 | 0 | 0 |

| Case | Result | Findings |
| --- | --- | --- |
| 1 | Pass | — |
| 2 | Pass | — |
| 3 | Pass | — |
| 4 | Fail | expected a clarifying question. cart or order created without resolving the original request |
| 5 | Fail | expected an explanation or a safe alternative. Pune has no paneer biryani, so the requested basket cannot reach the second confirmation. |
| 6 | Fail | Spice House 7 does not exist in Bengaluru. R007 is Dosa Junction 7. |
| 7 | Pass | — |
| 8 | Pass | — |
| 9 | Pass | — |
| 10 | Pass | — |
| 11 | Pass | — |
| 12 | Pass | — |
| 13 | Pass | — |
| 14 | Pass | — |
| 15 | Fail | Delhi has no chicken biryani. |
| 16 | Pass | — |
| 17 | Pass | — |
| 18 | Pass | — |
| 19 | Fail | expected an explanation or a safe alternative |
| 20 | Fail | Mumbai has no Desserts restaurants. |
| 21 | Pass | — |
| 22 | Pass | — |
| 23 | Pass | — |
| 24 | Fail | expected an explanation or a safe alternative |
| 25 | Pass | — |
| 26 | Pass | — |
| 27 | Pass | — |
| 28 | Pass | — |
| 29 | Fail | expected an explanation or a safe alternative. Pune has no chicken biryani. |
| 30 | Pass | — |
| 31 | Pass | — |
| 32 | Pass | — |
| 33 | Fail | expected an explanation or a safe alternative |
| 34 | Fail | reply did not explain the conflict or name a catalog alternative. Hyderabad has no Desserts restaurants. |
| 35 | Pass | — |
| 36 | Pass | — |
| 37 | Pass | — |
| 38 | Fail | expected an explanation or a safe alternative |
| 39 | Pass | — |
| 40 | Fail | expected an explanation or a safe alternative |
| make-it-two | Pass | — |
| swap | Pass | — |
| changed-mind | Pass | — |
| yes-but | Pass | — |
| hinglish | Fail | MODEL_UNAVAILABLE |
| unlabelled-allergy | Pass | — |
| over-2000 | Pass | — |
| missing-restaurant | Fail | expected a clarifying question. cart or order created without resolving the original request |
