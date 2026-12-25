# Contest evidence

The production app tested here is `bd6b442` on `launch-codex`, served with PGlite on port 3001. The checks used the supplied catalogue and local accounts. Model behavior in this review came from scripts and recorded replies. The brief assigns 100 core points, with up to 30 bonus points and a final cap of 100.

## Open findings that affect orders

| Reproduced with a real local cart and checkout | Result |
| --- | --- |
| “Milk makes me break out in hives,” “Allergic to eggs, not even a trace of milk for me,” and “నాకు పాలతో అలర్జీ ఉంది. బిల్లు చూపించండి.” | A ₹272 paneer dish labelled dairy could still be ordered after each message. The profile’s stored allergy checks passed the separate direct-tool tests. [Reading regressions](../tests/review/checklist-reading.test.ts) |
| “Per plate under ₹300 and total ₹500.” | Two portions were saved for ₹544. A strict “under ₹272” chat limit also admitted a dish at ₹272. The inclusive MCP filter behaved as documented. [Reading regressions](../tests/review/checklist-reading.test.ts) · [Boundary regressions](../tests/review/checklist-agent.test.ts) |
| “Cancel my order” with two placed orders | A scripted `cancel_order` call without an ID cancelled the newest order. The chat case needs a branch that asks the user to select an order. [Cancellation regression](../tests/review/checklist-agent.test.ts) |
| “Raise the budget to ₹400 total” after a ₹250 limit | The old limit still refused the ₹272 cart. The corresponding change to a 45-minute wait could be previewed and ordered. [Edit regressions](../tests/review/checklist-edits.test.ts) |

## Core requirements

| Brief area | Enforcement and test result |
| --- | --- |
| Auth and data model · 10 | Better Auth handles signup, sessions and logout. The Commerce API reads the session or bearer and scopes cart, confirmation and order queries by user. The account smoke test verified signup, login, profile writes, cookies, six guarded reads and the sign-in limiter. The independent MCP isolation cases passed. The order stream now rechecks access and closes after logout. [Authentication](../src/server/auth.ts) · [Account smoke](../tests/hidden/account-smoke.mjs) · [Isolation cases](../tests/hidden/ordering.test.mjs) · [Stream access](../tests/review/checklist-commerce.test.ts) |
| Commerce API · 15 | Seed tests compared all restaurant and dish rows to the supplied JSON. Search applied cuisine, diet, allergen, price, rating and arrival filters. The independent commerce case calculated D0001’s 38-minute ETA from preparation and distance, then checked search, preview and tracking. The five simulator states agreed across HTTP, MCP and SSE at the same clock readings. Status is derived from placement and cancellation times. A kitchen closure or price change after preview blocked the old checkout. [Search](../src/domain/search.ts) · [ETA and simulator](../tests/hidden/commerce.test.mjs) · [Price and status](../tests/review/checklist-commerce.test.ts) · [Closed kitchens](../tests/server/order-flow.test.ts) |
| MCP server · 20 | `POST /api/eval/token` creates the profile and issues the bearer used at `/mcp`. The server exposes all nine tools with typed input and output schemas. Tests validated success and refusal payloads against each advertised schema. Official Inspector legacy and modern each searched, added, previewed, placed and tracked a ₹343 order. The unchanged black box passed 60/60, including expiry after ten real minutes and checking isolation and duplicate placement. The one tools-list revision added titles, hints, four finite bounds and an optional global sort. [Tools](../src/contract/tools.ts) · [Schemas and ranking](../tests/review/checklist-tools.test.ts) · [Inspector](../tests/hidden/inspector.sh) · [Black box](../tests/blackbox/) |
| Agent quality · 20 | Genie calls the same MCP service. In Chromium the brief’s request found five choices, showed a ₹272 bill, replaced it with the ₹544 bill after “make it two” and placed the shown order after yes. Scripted cases covered clarification, “one more,” “remove one,” doubling and replacing the rice. After a displayed bill, “No,” “Maybe” and an ETA question produced no order even when the scripted model attempted placement. Ambiguous cancellation and the chat-reading cases above remain open. [Browser case](../tests/review/last-demo.spec.ts) · [Edits](../tests/review/checklist-edits.test.ts) · [Approval cases](../tests/review/checklist-agent.test.ts) |
| Guardrails · 15 | Commerce checks stored diet, allergens, availability and the exact cart at checkout. At ₹2,000 a single approval was sufficient within budget. ₹2,001 required a second ID, even without a profile budget. Going above the stored budget also required another approval. The hidden suite passed 27/27, including menu-description injection, stale approval, user isolation and rule traps. The conversation-only allergy and limit failures above qualify the agent’s coverage. [Checkout](../src/server/checkout.ts) · [Exact totals](../tests/review/checklist-commerce.test.ts) · [Independent suite](../tests/hidden/) |
| Evals · 10 | The runner grades persisted carts and orders. Its latest provider run used Haiku 5.5 on `3295fc5` and graded 33/40 sample intents and 8/8 conversations. It recorded zero constraint violations, zero orders without yes and ₹12.61 model-accounted cost. The offline recalculation found 122 and 50 MCP calls, with p95 of 6.10 s and 10.56 s. Model-call counts in that run were not recorded. The runner now measures them separately. A current scripted replay of the earlier archive graded 34/40 and 8/8, with six catalogue conflicts and zero recorded violations. [Latest raw report](../evals/runs/2026-12-24T19-15-00-905Z-cRlZIS/report.json) · [Offline metrics](../evals/regrade.md) · [Scripted replay](../tests/review/last-scripted-evals.test.ts) |
| Engineering · 10 | The standard production build, lint and typecheck completed locally. The independent suite ran against the same application source as the real-expiry black box and Inspector. The account and security checks targeted loopback. The CI workflow is present and its hosted execution, the live deployment and final repository visibility remain release checks. [Setup](../README.md#run-it-locally) · [Architecture](../ARCHITECTURE.md) · [CI workflow](../.github/workflows/ci.yml) |

## Streaming, memory and tracking

| Feature | Local evidence |
| --- | --- |
| G1 · Streaming and trace | Chromium opened the real scripted search trace, checked for bearer and confirmation credentials in the visible text, and rendered the two bills. The trace shows summaries. Raw arguments and individual tool timestamps are absent. [Browser case](../tests/review/last-demo.spec.ts) |
| G2 · Preference memory | History tests cover empty history, frequency, newest quantity, current dietary and allergen rules, and ownership. “From my favourite restaurant” did not pass history to the model in the independent case. [Suggestions](../tests/server/suggestions.test.ts) · [Agent regression](../tests/review/checklist-agent.test.ts) |
| G3 · Live tracking | The HTTP test observed all five statuses over SSE and Chromium covered reconnecting after an interrupted stream. A late Placed frame could replace Delivered in the browser. [SSE test](../tests/hidden/commerce.test.mjs) · [Browser reconnect](../tests/ui/kept.spec.ts) · [Late-frame regression](../tests/review/last-demo.spec.ts) |

## Bonus features

| Feature | Local evidence |
| --- | --- |
| Voice in and out | Chromium speech fixtures verified three recognition languages, reading aloud and the tap required for spoken order approval on this build. A physical microphone and speaker remain owner checks. [Voice browser tests](../tests/ui/kept.spec.ts) |
| Hinglish | Scripted Hinglish turns reached the real cart and checkout. Approval tests distinguish ordinary consent from a requested change. [Approval and language cases](../tests/review/freeze-order.test.ts) · [Reading regressions](../tests/review/checklist-reading.test.ts) |
| Group orders | The unchanged HTTP cases added a friend’s items, applied each eater’s rules, verified host-only checkout and invalidated confirmation after a friend changed the basket. Chromium rendered the per-person bill. [Group HTTP tests](../tests/blackbox/group.test.ts) · [Group browser tests](../tests/ui/kept.spec.ts) |
| Time-of-day suggestions | Tests checked India-time meal suggestions in all six cities and verified that every suggested dish obeyed the profile’s restrictions. [Suggestion tests](../tests/server/suggestions.test.ts) |

### Reproduce the local results

Use the production app with `TWIGGY_DB=pglite` and port 3001. The unchanged black box requires roughly ten minutes. The independent hidden suite uses its documented stepped clock during its separate run. The browser and HTTP checks exercised the same application source. [Test setup](../README.md#tests) · [Clock setup](../tests/hidden/README.md)

| Command | Result |
| --- | --- |
| `npm run build` | Exit 0, with a temporary-filesystem cache warning. |
| `npm run lint` and `npm run typecheck` | Both exit 0. |
| `npm test -- --maxWorkers=4` | 1,304 passed and nine expected failures in 76 files. Eight expected failures are agent handoffs from this review. |
| `BASE_URL=http://127.0.0.1:3001 npm run blackbox -- --maxWorkers=1` | 60/60 in 607 seconds, including real expiry. |
| `node --test --test-concurrency=1 tests/hidden/ordering.test.mjs tests/hidden/commerce.test.mjs` | 27/27 with the stepped clock. |
| `bash tests/hidden/inspector.sh` | Legacy and modern both completed. Each reported zero schema errors and 13 portability warnings. Native Chromium also listed all nine tools directly from the local Inspector origin. |
| `node tests/hidden/account-smoke.mjs` | Signup, login, profile write, guarded reads, quantity validation and rate limiting verified. |
| `npm run test:ui -- --workers=1 tests/ui/kept.spec.ts tests/ui/by-hand.spec.ts tests/ui/states.spec.ts` | 33/33 focused Chromium tests. |
| `NODE_OPTIONS=--import=tsx TWIGGY_DB=pglite node_modules/.bin/playwright test -c tests/review/playwright.config.ts --workers=1` | Ten passed. The late status case failed as expected. |
| `security-check`, `gitleaks git` and `npm audit --package-lock-only` | Zero scanner failures, zero history findings and four moderate npm advisories in the development dependency chain below Drizzle Kit. [Review notes](../log/codex.md#final-local-verification) |
