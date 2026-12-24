# Contest score check

This review covers `fd61d7a` on `foundation`, with application code at `62c62d7`. The build ran locally on PGlite with both provider keys empty. The points are the brief’s rubric weights. [Freeze findings and reproduction tests](../log/codex.md#third-review-before-freeze-brief-save-40)

## Core · 100 points

| Rubric | Evidence for this build | Open evidence and findings |
| --- | --- | --- |
| Auth and data model · 10 | Local signup, login, profile save, session handling and account isolation were exercised by HTTP and browser tests. The independent access check covers the public login routes and account-management route refusals. [Auth](../src/server/auth.ts) · [Schema](../src/db/schema.ts) | Hosted signup, the public test-login password and HTTPS session cookies require live evidence. |
| Commerce API · 15 | The full black-box suite covered filters, closed kitchens, cart isolation, cancellation and expiry. The independent HTTP suite calculates ETA from the dataset and checks the full order-status stream. The pool tests reproduced dead connections and verified no write replay on reconnect. [Black box](../tests/blackbox/) · [Independent commerce](../tests/hidden/commerce.test.mjs) · [Database probes](../tests/review/freeze-database.test.ts) | This build has local fault-injection evidence for connection handling. Neon behavior is unmeasured here. An older manual bill remains clickable after an edit in another tab. Checkout refused it in the browser test. |
| MCP server · 20 | Inspector listed nine tools. Both HTTP protocol paths used a real client to place and track a ₹343 order. Each run reported zero schema errors and 13 portability warnings. The full HTTP suite covered the real ten-minute expiry and schema, ownership and consent-ID behavior. [Tool contract](../src/contract/tools.ts) · [Inspector check](../tests/hidden/inspector.sh) | Hosted MCP, Claude Desktop and Cursor pairing are open for this build. The server can verify an ID and cart state for external clients. The external assistant is responsible for showing the bill and getting the user’s consent. |
| Agent quality · 20 | Scripted English, Hinglish, Hindi and Telugu approvals were exercised across typed text, spoken input and receipt buttons, solo and in a group. An ordinary scripted typed order took two messages in both builds. The polite dash variant took two here and four on `1cef1f0` when the user had to reopen the bill. [Approval checks](../tests/review/freeze-order.test.ts) · [Message counts](../tests/review/freeze-message-count.test.ts) | A question about twelve portions can leave an orderable bill for one. Dish swaps can reduce quantity. Two retry paths can resend chat text. Live-provider ordering and natural speech quality need fresh evidence. |
| Guardrails · 15 | The suites covered known labelled allergens, diets, catalogue-description isolation, ordinary no-approval refusal, hard total caps and a second approval for a ₹2,176 bill. [Guardrails](../tests/blackbox/guardrails.test.ts) · [Approval checks](../tests/review/freeze-order.test.ts) | An allergy followed by a colon is missed. A per-portion price ceiling can be bypassed at checkout. A punctuated cancellation can add a substitute. Consent can select a same-name substitute at a higher price. Chat-only ETA limits do not carry to a fresh manual preview in another tab. |
| Evals · 10 | The latest archive on `0a7e13a` records 30/40 sample intents and 8/8 conversations. The offline regrade gives 34/40 and 8/8. Both verdicts recorded zero violations and zero orders without approval on that archive. The run reported 3.075 and 6.25 mean tool calls and 4.508 s and 8.751 s median latency. Model-accounted cost was ₹12.4854. [Raw report](../evals/runs/2026-12-24T13-23-27-682Z-DiRUWB/report.md) · [Offline regrade](../evals/regrade.md#review-of-the-24-december-haiku-report) | Six archives replayed offline. Provider behavior on `62c62d7` remains unmeasured here. |
| Engineering · 10 | Node 22.23.1 and the documented install, default build and start worked in a fresh WSL disk clone. The keyless homepage and the token, demo setup and Inspector commands worked against localhost. Reviewed both documents against source and archived evidence. [Setup](../README.md#run-it-locally) · [Architecture](../ARCHITECTURE.md) | The README needs the owner’s AI paragraph, the hosted test-login details and the wording corrections in the review log. The published link and repository visibility were outside this review. |

## Good-to-have and bonus · local evidence

| Feature | Evidence | Remaining boundary |
| --- | --- | --- |
| Streaming and tool traces | One-worker Chromium suite covered streamed updates, the trace and interrupted streams. The independent retry probes reproduced duplicate and stale submissions. [UI tests](../tests/ui/) · [Retry tests](../tests/review/freeze-pages.spec.ts) | New-provider streams and fallback prose require a current provider run. |
| Preference memory | Suggestions and usual-order paths were covered by the unit suite. [Suggestions tests](../tests/server/suggestions.test.ts) | Real model selection of a usual dish remains unmeasured in this build. |
| Live order tracking | Local independent tests covered connection and status transitions. The browser fixture exercised the tracking interface. [Commerce checks](../tests/hidden/commerce.test.mjs) · [Server stream](../src/server/order-stream.ts) | Hosted streaming is unverified. |
| Voice | Browser transcript, speech controls and playback used test fixtures. Spoken approvals from all four tested language cases required a tap in the order matrix. [Voice UI](../tests/ui/kept.spec.ts) · [Order matrix](../tests/review/freeze-order.test.ts) | Physical input and output devices and pronunciation were outside this run. |
| Hinglish | Scripted server and browser flows exercised Hinglish. The archived Gemini conversation is historical evidence. [Language cases](../tests/agent/extras.test.ts) · [Archive comparison](../evals/regrade.md) | Native-speaker review and a conversation with the provider on this build remain open. |
| Group by link | Host and friend browser flows, HTTP group tests and the approval matrix covered per-person rules and cart changes. [Group HTTP](../tests/blackbox/group.test.ts) · [Order matrix](../tests/review/freeze-order.test.ts) | A second phone on the deployment remains unverified. |
| Time of day | Suggestions use India time and actual catalogue rows. [Suggestions implementation](../src/server/suggestions.ts) · [Suggestions tests](../tests/server/suggestions.test.ts) | The app implements time-based suggestions. The brief also lists weather as an option. |

## Submission evidence

| Checklist item | Review record |
| --- | --- |
| Public repo created after unlock, commits across five days | The first local commit is 22 December at 18:45 UTC. Repository visibility, creation time and the full submission window require separate confirmation. |
| Secret checks | The security scan reported zero FAIL categories. The dependency audit reported four moderate advisories in the development dependency chain. See the review log for the scanner observations and coverage. |
| Live incognito link | Production URL is in the README. All requests in this review targeted loopback. |
| README setup, feature status, logins and AI use | Keyless setup and local demo profiles were verified. The owner’s AI-log paragraph and hosted login details are pending. |
| Architecture, data model and trade-offs | Reviewed against source, deployment-independent behavior and the archived substitute example. The review log lists claims that still need narrower wording. |
| Required endpoints and tools | `POST /api/eval/token`, `/mcp` and the nine tool names were verified with Inspector and HTTP. |

The earlier review records remain in [log/codex.md](../log/codex.md) and the archived scores remain in [evals/regrade.md](../evals/regrade.md).

## Run record

| Check | This session |
| --- | --- |
| `npm run lint` | Exit 0 in the review worktree. |
| `npm run typecheck` | Exit 0 in a tracked-file snapshot including the independent tests. The first worktree attempt exited 2 on old files under the ignored `build/` folder. |
| `npm test -- --maxWorkers=4` | 951 passed and seven expected failures across 64 files, 38.54 seconds. Six expected failures reproduce findings in this review. |
| Playwright, one worker | Main suite 107 passed and three picture-only skips. Independent suite one passed and four expected failures, including the prior pending-preview case. |
| Full black box, one worker | 60/60 in 608.73 seconds, including real confirmation expiry. |
| Independent ordering and commerce | 27/27 in 26.84 seconds with the test clock. |
| Accounts and Inspector | Account smoke and both access cases passed. Inspector worked in both protocol modes. |
| Archived evaluation | All six reports replayed offline. No new model run or grader edit. |

The two local servers stopped and the disposable clone was removed.
