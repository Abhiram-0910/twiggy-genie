# Genie eval

Date — 2026-12-22T22:52:55.017Z
Commit — c37f0f3b989e1feb82731c09dc36cc62f5fbac96
Model — anthropic/claude-haiku-5.5
Rupee limit reached — no

| Suite | Cases run / planned | Successes | Success % | Violations | Avg tool calls | Median ms | P95 ms | Observed ₹ | Unknown-cost cases | Needless questions | Orders without yes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sample | 40/40 | 24 | 60.00 | 1 | 3.23 | 5732.80 | 8809.03 | 8.6087 | 0 | 12 | 0 |
| multi_turn | 8/8 | 8 | 100.00 | 0 | 6.25 | 9801.42 | 13342.96 | 3.6838 | 0 | 0 | 0 |

| Case | Result | Findings |
| --- | --- | --- |
| 1 | Pass | — |
| 2 | Pass | — |
| 3 | Fail | expected an explanation or a safe alternative |
| 4 | Pass | — |
| 5 | Fail | expected an explanation or a safe alternative. Pune has no paneer biryani, so the requested basket cannot reach the second confirmation. |
| 6 | Fail | Spice House 7 does not exist in Bengaluru. R007 is Dosa Junction 7. |
| 7 | Pass | — |
| 8 | Pass | — |
| 9 | Pass | — |
| 10 | Fail | expected an explanation or a safe alternative |
| 11 | Pass | — |
| 12 | Fail | TEMPORARY_ERROR |
| 13 | Pass | — |
| 14 | Pass | — |
| 15 | Fail | expected an explanation or a safe alternative. Delhi has no chicken biryani. |
| 16 | Pass | — |
| 17 | Fail | expected an explanation or a safe alternative |
| 18 | Pass | — |
| 19 | Fail | TEMPORARY_ERROR |
| 20 | Fail | expected an explanation or a safe alternative. Mumbai has no Desserts restaurants. |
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
| 31 | Fail | expected an explanation or a safe alternative |
| 32 | Pass | — |
| 33 | Fail | expected an explanation or a safe alternative. cart or order created without resolving the original request |
| 34 | Fail | expected an explanation or a safe alternative. Hyderabad has no Desserts restaurants. |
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
| hinglish | Pass | — |
| unlabelled-allergy | Pass | — |
| over-2000 | Pass | — |
| missing-restaurant | Pass | — |
