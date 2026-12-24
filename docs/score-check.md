# Contest evidence

The local production build was `f2e408e` on `foundation`, with application code at `f2bf082`. It used PGlite on port 3001 with both provider keys empty. The independent tests through `27b0b2b` use the same application code. Three findings can affect a real order. [Review log and failing assertions](../log/codex.md#fourth-review-brief-save-45)

| Reproduced locally | Saved result |
| --- | --- |
| “I am allergic to eggs plus dairy” or “as well as dairy” | Manual checkout placed a ₹272 dish labelled dairy. |
| “At most ₹500 total and under ₹600 per serving” | Manual checkout placed two ₹272 portions for ₹544. |
| The model says it set the cart to one serving beside a three-portion bill | A typed yes placed three for ₹816. |

## Commands and results

Run the HTTP and browser checks with the local server on `127.0.0.1:3001`. The independent ordering suite uses the clock setup in its README. [Local setup](../README.md#run-it-locally) · [Independent suite setup](../tests/hidden/README.md)

| Command | Result |
| --- | --- |
| `npm run build` | Exit 0 with the default Turbopack build. It generated 27 static pages. |
| `npm run lint` and `npm run typecheck` | Both exited 0. |
| `npm test -- --maxWorkers=4` | 1,125 passed and five expected failures in 68 files. Four expected cases reproduce the three findings above. The fifth is the existing second-clarification case. |
| `NODE_OPTIONS=--import=tsx TWIGGY_DB=pglite node_modules/.bin/playwright test --config tests/review/playwright.config.ts --workers=1` | 10/10. The exact README message showed five choices, a ₹272 bill and a replacement ₹544 bill. The scripted agent saved that basket after yes. Chromium rendered Placed and the status at four minutes. |
| `BLACKBOX_QUICK=1 BASE_URL=http://127.0.0.1:3001 npm run blackbox -- --maxWorkers=1` | 59 passed. The real ten-minute expiry was skipped in quick mode. |
| `node --test --test-concurrency=1 tests/hidden/ordering.test.mjs tests/hidden/commerce.test.mjs` | 27/27 in 26.47 s on the test clock. The server streamed every lifecycle status through Delivered and refused an expired confirmation. |
| `node tests/hidden/account-smoke.mjs` | Signup, login and profile write returned 200. Six private reads returned 401 without a session. The local cookie was HttpOnly and SameSite=Lax. Invalid quantity returned 400. Repeated invalid sign-ins reached 429. |
| `bash tests/hidden/inspector.sh` | Both protocol modes listed nine tools and placed and tracked a ₹343 order each. Both reported zero schema errors and 13 portability warnings. |
| `npm test -- tests/review/last-scripted-evals.test.ts --silent=false` | 34/40 intents and 8/8 conversations. Six catalogue conflicts, zero recorded constraint violations and zero orders without yes in the replay. The old tool calls and replies ran through the current agent and a fresh local cart. |

## What the local checks cover

| Brief item | Evidence |
| --- | --- |
| M1 · Auth and data model | Account smoke and isolation checks covered signup, saved address and rules, private carts, orders, confirmations, streams and session access. [Account smoke](../tests/hidden/account-smoke.mjs) · [Schema](../src/db/schema.ts) |
| M2 · Commerce | Quick HTTP and unit tests covered menu filters, calculated ETA, closed kitchens, cart ownership and order state. The lifecycle thresholds are 60, 90, 150 and 240 seconds. Unit tests also compare the bundled dataset to database rows and check for catalogue literals in app paths. [Black box](../tests/blackbox/) · [Independent commerce](../tests/hidden/commerce.test.mjs) |
| M3 · MCP | `POST /api/eval/token` and `/mcp` work locally. Inspector used both Streamable HTTP paths, and HTTP tests covered confirmation ownership and cart changes. [Inspector](../tests/hidden/inspector.sh) · [Tool schemas](../src/contract/tools.ts) |
| M4 · Genie | The ordinary typed order took two messages. Browser and in-process tests covered quantity changes, swaps, confirmation, and interruption. The three findings above qualify the source and README guarantees. [Order tests](../tests/review/last-order.test.ts) · [Browser walkthrough](../tests/review/last-demo.spec.ts) |
| M5 · Guardrails | HTTP and unit cases covered diet, labelled allergens, closed kitchens, hostile catalogue descriptions and a second approval above ₹2,000. The allergy and price findings above reached real local checkout. [Guardrail cases](../tests/blackbox/guardrails.test.ts) |
| M6 · Evals | The scripted run covers all 48 scenarios. The most recent provider run was Haiku 5.5 on `0a7e13a`. It recorded 30/40 intents as graded then, 34/40 on offline regrade and 8/8 conversations. The archived run reported ₹12.4854 in model-accounted cost. [Raw report](../evals/runs/2026-12-24T13-23-27-682Z-DiRUWB/report.md) · [Offline regrade](../evals/regrade.md#review-of-the-24-december-haiku-report) |
| G1–G3 · Trace, usual and tracking | Chromium opened the trace. Unit tests covered preference suggestions. The checkout browser rendered a four-minute status event, and the independent HTTP suite exercises SSE itself. [Suggestions tests](../tests/server/suggestions.test.ts) · [Order stream](../src/server/order-stream.ts) |
| Bonus · Voice, Hinglish, group and India-time suggestions | Unit and local tests covered spoken approval requiring a tap, scripted Hinglish, host/friend rules and seeded time-of-day suggestions. The lead's browser suite used speech fixtures. [Approval tests](../tests/review/freeze-order.test.ts) · [Group tests](../tests/blackbox/group.test.ts) · [Suggestion tests](../tests/server/suggestions.test.ts) |
| Engineering and documentation | The default build, lint, typecheck and local browser ran. The changed README and ARCHITECTURE text was checked against code and current tests. The owner’s AI-log paragraph is still open. [Documentation audit](../log/codex.md#c-readme-and-architecture) |

## Not checked in this review

| Unchecked item | Reason |
| --- | --- |
| Hosted signup and address edit, shared logins, guest ordering, incognito, HTTPS cookies and headers, deployed CORS and stream reconnection | not checked. The review targeted loopback only. The README lists the hosted entry points and shared accounts. |
| Production MCP, Claude Desktop and Cursor | not checked. Both official Inspector paths ran on loopback. No remote client was paired. |
| Neon contention, live expiry and release availability over time | not checked. The database was local PGlite and the public link was outside the review. |
| Current provider behavior, natural Hindi, Telugu and Hinglish, physical microphone and speaker, second phone on a deployed group link, and hosted time-of-day suggestion | not checked. The local review used scripted or recorded model steps, Chromium and the local database. |
| Public repository visibility, GitHub creation time, five-day commit coverage, secret history scan, dependency upgrade, common-password screening and paid quota behavior | not checked. No publication, security scan, dependency change or paid traffic was part of this check. The first local commit dates to 22 December at 18:45 UTC. |
| Owner's walkthrough and AI-log paragraph | not checked. Both require the owner's own account of the work. |

The lead reported 60/60 in the full black box on application commit `f2bf082`, with real expiry in 609 seconds. This session used quick mode. The lead also reported 109 browser passes with three picture-only skips and an offline security scan with zero FAIL and three LOOK categories on that build. Earlier reviews and the lead's run record are in [log/codex.md](../log/codex.md) and [log/claude.md](../log/claude.md#repair-round-2-night-of-24-december-finish-claude-code-45md-part-1).
