# Contest evidence

This review used the application source at `365047b`, which combines Claude Code’s rules, language and recovery handoff with Antigravity’s site handoff. Port 3001 ran a production build with PGlite and the supplied catalogue. The brief assigns 100 core points and up to 30 bonus points, capped at 100.

## Findings that affect orders

| Finding | Evidence |
| --- | --- |
| A Hinglish butter warning went unread and the ₹272 dairy-labelled paneer order was saved. | The 40-sentence checkout review caught 19 of 20 restrictions and asked unnecessary questions on 18 of 20 benign messages. All eight references to an unrelated or earlier price blocked checkout. [Four-language cases](../tests/review/round56-language-rules.test.ts) |
| The spoken bill check accepts an incomplete transcript with the right amount. | The server starts its consent clock from the browser’s report and checks the sums. It has no independent record of the audio that played or of who said yes. [Voice cases](../tests/review/round56-voice.test.ts) |
| A cancellation picked the order the user expressly wanted to keep. | When the named paneer order was already preparing, Genie cancelled the dosa instead. [Cancellation regression](../tests/review/round56-checklist.test.ts) |
| The voice transcript displayed a different instruction from the one sent for checkout. | Three local cases showed the wrong allergen instruction, quantities assigned to the wrong dish, or a different dish. Currency and food rules still held in the four tested answer-language settings. [Language cases](../tests/review/round56-language-display.test.ts) |

## The seven core areas

| Area | Evidence |
| --- | --- |
| Auth and data model · 10 | Better Auth provides account sessions. The Commerce API and MCP scope data to the active identity. The individual key endpoints return an opaque ID, creation time and expiry, and can end one key. The database stores token hashes and has no last-use field. [Auth](../src/server/auth.ts) · [Key tests](../tests/server/api.test.ts) · [Account and cart scope](../tests/review/round56-checklist.test.ts) |
| Commerce API · 15 | The seeded catalogue drives search, pricing, diet and preparation time. Checkout refuses closed kitchens and rechecks the exact cart. MCP, HTTP and SSE report the same UTC status history, including when a reconnect starts after earlier stages. The page still needs to display those times. [Commerce cases](../tests/hidden/commerce.test.mjs) · [Status parity](../tests/review/checklist-commerce.test.ts) · [Status UI](../tests/ui/checklist.spec.ts) |
| MCP server · 20 | The test-token endpoint creates a user and issues the bearer. Nine typed tools cover search through cancellation. The local docs run used one bearer to list tools and to find, add, preview, explicitly confirm and track a ₹272 order. The published token example needs port 3001 in place of 3003. [Tools](../src/contract/tools.ts) · [Published schema checks](../tests/review/checklist-tools.test.ts) · [Docs review](../log/codex.md#d-public-site-and-developer-walkthrough) |
| Agent quality · 20 | Scripted turns cover cart edits, clarification, and a separate explicit approval. The independent review checks that non-consent and invalid spoken approval leave order history unchanged. The test corpus exposes the difference between recognized rules and language the reader does not handle. [Edits](../tests/review/checklist-edits.test.ts) · [Spoken approval](../tests/review/round56-voice.test.ts) |
| Guardrails · 15 | Stored diet and labelled allergen rules hold in cart and checkout. A hard total limit refuses preview. Above the profile budget or ₹2,000, checkout needs a second approval. Restaurant descriptions are omitted from tool results. The conversational dairy miss above remains open. [Checkout](../src/server/checkout.ts) · [Budget boundaries](../tests/review/checklist-commerce.test.ts) · [Independent ordering checks](../tests/hidden/ordering.test.mjs) |
| Evals · 10 | The runner grades persisted carts, orders and consent using the supplied intents. New reports include case timestamps, mean/median/p95 latency, average tool calls, separate MCP and model call counts, recorded violations and a mean for cases with complete cost data. Cost is calculated from reported usage. The most recent archived Haiku run is from `3295fc5` and graded 33 of 40 intents and 8 of 8 conversations. [Runner](../evals/runner.ts) · [Archived report](../evals/runs/2026-12-24T19-15-00-905Z-cRlZIS/report.json) |
| Engineering · 10 | This review built the app from a tracked-source archive, audited the site copy, and worked through the published MCP setup. The repository contains the setup, architecture, licence, CI workflow and test suites. Publication and deployment depend on the release owner. [Setup](../README.md#run-it-locally) · [Architecture](../ARCHITECTURE.md) · [Site corrections](../log/codex.md) |

## Streaming, memory and tracking

| Feature | Local evidence |
| --- | --- |
| Streaming and tool trace | Playwright review cases exercise the streamed bill and expanded tool trace. [Browser checks](../tests/ui/checklist.spec.ts) |
| Preference memory | The suggestions tests cover prior-order frequency, quantity, ownership and current food rules. The agent checks cover the most-used restaurant and the response when there is no order history. [Suggestions](../tests/server/suggestions.test.ts) · [Agent checklist](../tests/agent/checklist.test.ts) |
| Live tracking | SSE pushes derived status updates. Polling rechecks the bearer or session, and the browser ignores a delayed frame older than the status it already shows. [Stream](../src/server/order-stream.ts) · [Status display](../tests/web/newest-order.test.ts) |

## Bonus

| Feature | Local evidence and limits |
| --- | --- |
| Voice in and out | Server tests use scripted transcripts and a local provider fixture to exercise live approval. Browser microphone fallback asks for a tap. Physical audio and Google’s live behavior were outside this run. [Voice tests](../tests/voice/) |
| Hinglish | Spoken approval was tested with a scripted transcript. The independent typed set found the dairy miss and three needless questions in the Hinglish controls. [Voice approval](../tests/voice/order.test.ts) · [Checkout cases](../tests/review/round56-language-rules.test.ts) |
| Group orders | HTTP cases check the host’s and friends’ carts, each person’s food rules, host-only checkout and invalidation when a friend changes the basket. [Group suite](../tests/blackbox/group.test.ts) |
| Time-based suggestions | The service tests check suggestions by India-time meals and confirm dishes fit stored rules. [Suggestion tests](../tests/server/suggestions.test.ts) |

## Verification on one application build

| Check | Result |
| --- | --- |
| `npm run build` | Exit 0 on the default Turbopack build. It generated 98 static pages and reported a workspace-root warning from the nested archive. |
| `npm run lint` and `npm run typecheck` | Both exited 0. |
| `npm test -- --maxWorkers=2` | 1,872 passed and 28 expected failures across 96 files. The review added 27 expected failures with the desired behavior retained as assertions. |
| Unchanged `npm run blackbox -- --maxWorkers=2` | 60 of 60 in 606.78 seconds with the real ten-minute confirmation expiry. |
| Local hidden suite | 27 of 27 in 26.68 seconds using the documented stepped clock. These are the repository’s independent checks. |
| Official MCP Inspector 2.20.0 | Legacy and modern each listed nine tools and placed and tracked a ₹343 order. Each reported zero schema errors and 13 portability warnings. The protocol traces show initialization in legacy mode and discovery in modern mode. |
| Account smoke and security | The account smoke completed. The scanner reported zero failed categories and four flags described in the review log. The new commit range had no Gitleaks findings before the documentation commit. |
| Chromium with one worker | Site 11 of 11, voice 16 of 16 and review 11 of 11. The focused checklist/language run reported 22 passes, including the expected status-timestamp failure, and two failures from a hardcoded localhost:3000 test allowance on the required port 3001. |
| Offline eval check | Seven archives recalculated. The original reports compare unchanged to the integration base. |

See the review log for the checklist counts and remaining owner checks. [Round 56](../log/codex.md#round-56-independent-review)
