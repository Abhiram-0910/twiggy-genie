# How AI was used

One page in place of the work logs of the agents. The commits of all of them are in the Git history.

## Who did what

Abhiram, the owner, planned the app and decided. He wrote the prompts together with Claude Chat, and no release went out without his word. Three coding agents worked from those prompts, each in its own copy of the repository and on its own branch:

| Agent | Built | Reviewed |
| --- | --- | --- |
| Claude Code | Server, database, login, MCP, Genie, the rules in code, the live voice, Hindi and Telugu, the present pages of the app. Merged all branches | The work of the other two before each merge |
| Codex | Search, arrival times, order status, the HTTP tests, the eval runner and its graders | Claude Code's work, in every round from the first on |
| Antigravity | The first pages and the first voice, the group pages, the site with its documentation | The pages in a real browser, on laptop and phone sizes |

Genie himself runs on claude-haiku-5.5, with gemini-3.5-flash-lite as the spare. The voice is gemini-4-live.

## How it was checked

The agent that wrote a part never had the last word on it. Codex wrote the graders and Claude Code the agent that they grade, so neither could make its own number look better. For most faults the reviewer wrote a test that failed. The repair then had to turn it green without touching what it demands, and these tests are still in [tests/review](../tests/review).

A number in the documents comes from a command that ran. Eval reports are stored as they came out, also the bad ones: [what failed and why](evals.md), [the review of the grades](../evals/regrade.md), [all raw reports](../evals/runs). When Codex corrected his grader, both numbers stayed: 31 of 40 as first graded and 34 of 40 after the review, for the run of 26 December.

## What went wrong

| The mistake | Found by | Repaired |
| --- | --- | --- |
| A yes to "Should I order a lassi?" placed the paneer bill beside it. | Codex, second review | Code asks for the order itself, `src/agent/order-question.ts` |
| Genie took three portions back to one, to stay in the budget. | A trial with the live model, one time in three | `src/agent/quantity.ts` |
| "I am allergic to: dairy." was not read as a rule, because of the colon. It was the third review in a row with a sentence that no word list knew. | Codex, third review | One reader for all lists, and an unknown sentence falls to the stricter side, `src/agent/plain.ts` |
| Each round of longer word lists missed the next way to name an allergy. | Codex, ten new sentences that went by in silence | Code no longer guesses. What it cannot place it asks about, `src/agent/unplaced.ts` |
| In intent 33 a substitute went into the cart before the user agreed. | The eval of 23 December | A lock in code, [the story](../ARCHITECTURE.md#an-eval-failure) |
| The grader counted right refusals as wrong, in several runs. | Claude Code, with the raw data | Codex corrected his grader, [review](../evals/regrade.md) |
| 500 characters of "haan ji haan ji" kept the server busy for minutes. | Claude Code, in a security check | `src/agent/clear-yes.ts` walks over the words, below a millisecond |
| "Speak to me in Telugu" changed the page, and Genie said that he cannot do that. | The owner's chat, on the live link | The profile is changed by code, and the prompt names only what no page offers, `src/agent/profile-wish.ts` |

More of them, from the first two days: [what-broke.md](what-broke.md). The owner read the Hindi and Telugu sentences of version `063a081` on 27 December. Nobody has read [those that came later](language-check.md).

## In the owner's words

Where AI helped, what he checked himself, where he overruled it and what he kept for himself: [his answers in the README](../README.md#how-ai-was-used).
