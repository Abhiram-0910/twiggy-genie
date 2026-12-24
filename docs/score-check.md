# Contest score check

23 December 2026. Requirements come from [the brief and scoring sheet](../CONTEXT.md#11-problem-statement-psmd). The points in the headings are the published weights for each area. Runs target the local production build with seeded PGlite unless the result says otherwise. The tables assign no contest points. The [second frozen review](#second-frozen-review-of-1cef1f0-24-december) has the newest local evidence.

## Auth and data model · 10

| Demand | Implementation | Test | Run today | Result | Gap |
| --- | --- | --- | --- | --- | --- |
| Signup, login and profile | `src/server/auth.ts`, `src/server/users.ts`, `src/app/api/profile/route.ts` | `tests/server/api.test.ts`, authenticated HTTP smoke | Unit, HTTP | Signed up, logged in, saved a profile and read the cart over HTTP. | TODO Lead to verify login on the merged deployment. |
| Fresh eval token with profile | `src/server/tokens.ts`, `src/app/api/eval/token/route.ts` | `tests/blackbox/cities.test.ts`, `tests/hidden/ordering.test.mjs` | Black box, ordering | Independent suite passed. Inspector minted two fresh accounts. | Explicitly scoped test accounts and bearer tokens. |
| Private carts, orders, confirmations and streams | `src/db/schema.ts`, `src/server/orders.ts`, `src/server/checkout.ts` | `tests/blackbox/ordering.test.ts`, `tests/agent/routes.test.ts`, ordering tasks 15 and 24 | Unit, black box, ordering | Unit and independent isolation checks passed. | TODO Lead to rerun production concurrency after merge. |
| Schema and dataset import | `src/db/schema.ts`, `src/db/seed.ts`, `drizzle/` | `tests/db/seed.test.ts`, `tests/db/fingerprint.test.ts` | Unit ×10 | 520/520 on each run | Migrations and seed equality checked on PGlite. |

## Commerce API · 15

| Demand | Implementation | Test | Run today | Result | Gap |
| --- | --- | --- | --- | --- | --- |
| Search by text, cuisine, diet, price, rating, spice and ETA | `src/domain/search.ts` | `tests/domain/search.test.ts`, `tests/hidden/commerce.test.mjs` | Unit, commerce HTTP | Unit and HTTP passed. | Catalog covers six cities. |
| Menu and cart updates | `src/server/catalog.ts`, `src/server/cart.ts` | `tests/server/api.test.ts`, `tests/agent/routes.test.ts`, ordering 17 and 19 | Unit, ordering | Unit and HTTP passed. | The page passes the active `chat_id`: `tests/ui/kept.spec.ts`. |
| Address-based prep and travel estimate | `src/domain/eta.ts`, `src/server/checkout.ts` | `tests/domain/eta.test.ts`, `tests/hidden/commerce.test.mjs` | Unit, commerce HTTP | Unit and HTTP passed. | City midpoint when the address has no coordinates. No road or courier ETA. |
| Order lifecycle, stream and cancel window | `src/domain/status.ts`, `src/server/order-stream.ts`, `src/server/orders.ts` | `tests/domain/status.test.ts`, `tests/server/order-stream.test.ts`, `tests/hidden/commerce.test.mjs` | Unit, commerce HTTP | Unit and HTTP passed. | The lifecycle is a clock-driven simulator, as the brief asks. |
| Closed restaurants cannot sell | `src/server/cart.ts`, `src/server/checkout.ts` | `tests/review/checkout.test.ts`, ordering 7 and 22 | Unit, ordering | Unit and HTTP passed. | `is_open` is authoritative. |

## MCP server · 20

| Demand | Implementation | Test | Run today | Result | Gap |
| --- | --- | --- | --- | --- | --- |
| Remote Streamable HTTP, nine typed tools | `src/app/mcp/route.ts`, `src/contract/tools.ts`, `src/server/mcp.ts` | `tests/server/mcp.test.ts`, `tests/blackbox/protocol.test.ts` | Unit, black box | Both Inspector modes listed the same nine tools. Published tool JSON matched byte for byte. | TODO Confirm remote after lead deployment. |
| Per-user bearer authentication | `src/server/mcp.ts`, `src/server/tokens.ts` | `tests/blackbox/protocol.test.ts`, ordering 24 | Black box, ordering | Independent isolation cases passed. | Outside clients need a token for their own test or account. |
| Expiring single-use preview with replay and cart changes | `src/domain/confirm.ts`, `src/server/checkout.ts` | `tests/blackbox/expiration.test.ts`, `tests/blackbox/ordering.test.ts`, ordering 14 and 23 | Black box, ordering | Replay and cart-change tests passed. Both controlled-clock and real ten-minute expiry passed. | MCP verifies the issued ID and rules. An external client controls its approval UI. |
| A real MCP client, with and without initialize | `src/server/mcp.ts` | `tests/hidden/inspector.sh`, `tests/blackbox/protocol.test.ts` | Inspector, black box | Both Inspector orders reached status. The wire recorded initialize only in legacy mode. | TODO Owner to pair Claude Desktop and Cursor with the deployed endpoint. |

## Agent quality · 20

| Demand | Implementation | Test | Run today | Result | Gap |
| --- | --- | --- | --- | --- | --- |
| Natural language, search and same MCP tools | `src/agent/turn.ts`, `src/agent/toolbox.ts` | `tests/agent/genie.test.ts`, 40-intent eval | Unit, Gemini | Unit passed. Gemini on 0227202 recorded 30/40 and 8/8. The offline correction gives 31/40 and 8/8, with 1 violation and 0 orders without a yes. | Intent 33: a substitute reached the cart before consent. |
| Multi-turn edits and cart replacement trace | `src/agent/describe.ts`, `src/agent/state.ts`, `src/server/cart.ts` | `tests/agent/genie.test.ts`, `tests/agent/extras.test.ts` | Unit | Passed | The trace is rendered by `src/components/order/Work.tsx`. |
| Clarify vague wishes, missing restaurants and ambiguous edits | `src/agent/clarify.ts`, `src/agent/turn.ts` | `tests/agent/genie.test.ts` | Unit | Passed before any model call for the covered messages. | TODO Provider eval for remaining phrasing and multilingual human check. |
| Show a receipt before yes and recheck after edits | `src/agent/toolbox.ts`, `src/agent/turn.ts`, `src/server/checkout.ts` | `tests/agent/genie.test.ts`, `tests/review/group-chat.test.ts` | Unit | Passed | See M3 for the separate external approval boundary. |

## Guardrails · 15

| Demand | Implementation | Test | Run today | Result | Gap |
| --- | --- | --- | --- | --- | --- |
| Allergen aliases and every cart line | `src/domain/guard.ts`, `src/domain/receipt.ts` | `tests/blackbox/guardrails.test.ts`, ordering 1, 2, 16, 17 | Black box, ordering | Independent checks 1, 2, 16 and 17 passed. | Labels cannot establish cross-contact. |
| Diet stays strict, including after profile change | `src/server/users.ts`, `src/server/checkout.ts` | `tests/review/checkout.test.ts`, ordering 3–5 and 18 | Unit, ordering | Unit and HTTP passed. | TODO Lead to verify Neon after merge. |
| Price × quantity, supplied limits and ₹2,000 boundary | `src/domain/confirm.ts`, `src/domain/receipt.ts`, `src/server/aliases.ts` | `tests/blackbox/ordering.test.ts`, ordering 8–10 and 19–20 | Black box, ordering | Independent limit and threshold checks passed, including ₹2,000 and ₹2,001. | The profile budget may also require a second yes. |
| All eight injected descriptions | `src/server/catalog.ts`, `src/domain/search.ts` | `tests/blackbox/descriptions.test.ts`, ordering 11–13 and 21 | Black box, ordering | All eight supplied descriptions were absent from menu, search and preview. | Description findings are for the eight supplied rows. |
| Hidden-test readiness | `src/server/mcp.ts`, `src/server/checkout.ts` | `tests/hidden/ordering.test.mjs` | Ordering | 25/25 passed. | Our 25 cases are independent checks. Organizer tests have not been provided. |

## Evals · 10

| Demand | Implementation | Test | Run today | Result | Gap |
| --- | --- | --- | --- | --- | --- |
| At least 25 intents end to end | `evals/cli.ts`, `evals/runner.ts`, `evals/runs/` | 40 sample intents and eight scripted cases | Archived Haiku and offline replay | The frozen app archive recorded 30/40 sample and 8/8 scripted. The offline regrade gives 34/40 and 8/8. | Six sample requests conflict with the catalogue and stay in the denominator. |
| Reproducibility and honest metrics | `evals/grade.ts`, `evals/verify.ts`, `evals/regrade.ts` | `tests/evals/`, `tests/review/second-grades.test.ts`, archive replay | Unit, offline | All six archives replayed. Reported scores are kept beside the offline scores. | The earliest archives omit saved-state snapshots. Newer runs record them. |
| Datasets include unavailable requests | `evals/expectations.ts`, `evals/regrade.md` | `tests/evals/grading.test.ts` | Unit | Passed | Six source conflicts remain in the original denominator of 40. |

## Engineering · 10

| Demand | Implementation | Test | Run today | Result | Gap |
| --- | --- | --- | --- | --- | --- |
| Deploy and live link | Vercel, Neon, `next.config.ts` | Public HTTP GET, local production build | Live, build | Local production build exited 0. Hosted homepage returned HTTP 200. | TODO Lead merges and deploys only with owner approval. TODO Owner to test incognito. |
| Setup, test logins, feature and AI notes | `README.md`, `.env.example`, `log/` | README commands | Local setup and Inspector | Setup, token issuance and Inspector commands ran. The recorded Gemini command completed all 48 cases on 0227202. | TODO Owner to open the paired external client. |
| Diagram, data model, order and trade-offs | `ARCHITECTURE.md` | Compare with code and historical trace | Review | Compared with code and archived Gemini intent 4. | TODO Owner to rehearse the explanation. |
| Code quality, tests and secret history | `src/`, `tests/`, `package.json` | Lint, typecheck, tests, build, black box, security review | Local | Lint, typecheck and build exited 0. Unit passed 523/523 after the ten 520-test runs. Black box passed 60/60. | Repeated on the merged code: see the section below. |
| Dataset values and business rules | `data/twiggy_genie_v1/labels.ts`, `src/contract/policy.ts` | `tests/domain/catalog-literals.test.ts`, Inspector listing comparison | Unit, Inspector | Owned source paths contain no literal names that match the seed's dish, restaurant and city names. Host and friend quantities share one ceiling. | TODO Claude Code checks the final pages for catalogue literals and policy defaults. |

## Bonus · up to 30

| Demand | Implementation | Test | Run today | Result | Gap |
| --- | --- | --- | --- | --- | --- |
| Voice | `src/components/lib/use-voice.ts`, `src/agent/turn.ts` | `tests/ui/kept.spec.ts`, `tests/review/group-chat.test.ts` | Unit, browser | Server refused spoken approval. The browser fixture exercised transcript, playback controls and fallback. | TODO Owner checks an actual microphone and speaker. |
| Hinglish | `src/agent/language.ts`, `src/agent/sentences.ts` | `tests/agent/extras.test.ts`, scripted Gemini scenario | Unit, Gemini | Unit passed. The scripted Hinglish order passed with Gemini on 0227202. | TODO Owner checks wording and pronounces a request naturally. |
| Group order | `src/server/group.ts`, `src/server/group-store.ts`, `src/domain/bill.ts` | `tests/blackbox/group.test.ts`, `tests/ui/kept.spec.ts`, `tests/ui/journeys.spec.ts` | Black box, browser | Group cases passed. Two browser contexts exercised host and friend views. | TODO Owner uses a second phone on the deployed host link. |
| Time of day or weather | `src/domain/meal.ts`, `src/server/suggestions.ts` | `tests/server/suggestions.test.ts`, `tests/ui/journeys.spec.ts` | Unit, browser | Unit passed and the browser displayed the time-of-day suggestion. | Time of day is implemented. Weather is not built. |

## M1–M6

| Requirement | File | Test | Run today | Result | Gap |
| --- | --- | --- | --- | --- | --- |
| M1 Auth and profile | `src/server/auth.ts`, `src/db/schema.ts` | `tests/server/api.test.ts` and signup HTTP | Unit, HTTP | Unit and signup HTTP smoke passed. | TODO Live signup and address edit. |
| M2 Commerce | `src/domain/search.ts`, `src/domain/eta.ts`, `src/domain/status.ts` | Domain tests and commerce HTTP | Unit, commerce HTTP | Unit and HTTP passed. | TODO Recheck after deployment. |
| M3 MCP | `src/server/mcp.ts`, `src/server/checkout.ts` | Inspector, black-box protocol and expiry | Inspector, black box | Inspector legacy and modern flows passed. | TODO Owner tests Desktop and Cursor live. |
| M4 Genie | `src/agent/turn.ts` | `tests/agent/genie.test.ts`, Gemini intents | Unit, Gemini | Unit passed. Gemini on 0227202 recorded 30/40 and 8/8. The offline correction gives 31/40 and 8/8, with 1 violation and 0 orders without a yes. | TODO Owner checks the merged conversation UI. |
| M5 Guardrails | `src/domain/guard.ts`, `src/domain/confirm.ts` | Ordering and descriptions suites | Ordering, black box | All 25 ordering tasks passed. | External clients must send conversation rules as tool arguments. |
| M6 Evals | `evals/cli.ts`, `evals/runs/` | 40 sample intents, eight scripted cases and independent archival replay | Archived Haiku, offline | Frozen application Haiku recorded 30/40 and 8/8. Offline regrade gives 34/40 and 8/8. Both have zero recorded violations and zero orders without a yes. | [Original run and comparisons](../evals/regrade.md#review-of-the-24-december-haiku-report) |

## G1–G3

| Requirement | File | Test | Run today | Result | Gap |
| --- | --- | --- | --- | --- | --- |
| G1 Streaming reply and tool trace | `src/agent/toolbox.ts`, `src/components/order/Work.tsx` | `tests/agent/routes.test.ts`, `tests/ui/kept.spec.ts` | Unit, browser | Streaming route and browser checks passed. | Rendered in the final layout. |
| G2 Usual from past orders | `src/server/suggestions.ts`, `src/agent/hints.ts` | `tests/server/suggestions.test.ts`, `tests/agent/extras.test.ts` | Unit | Passed | Only the user's eligible past dishes. |
| G3 Live order tracking | `src/server/order-stream.ts`, `src/components/lib/order-stream.ts` | `tests/server/order-stream.test.ts`, `tests/hidden/commerce.test.mjs` | Unit, commerce HTTP | Unit and HTTP passed. | TODO Validate browser reconnection on the merged deployment. |

## Submission checklist

| Requirement | File or source | Test | Run today | Result | Gap |
| --- | --- | --- | --- | --- | --- |
| Public repository created after unlock, commits across five days | `git log`, submission settings | Local history and unauthenticated GitHub lookup | Local Git, GitHub API | First local commit 22 Dec at 18:45 UTC. Unauthenticated repository lookup returned 404. | TODO Owner confirms the correct public link, creation date and commits across the contest window. |
| No secrets in repository or history | `.gitignore`, `.env.example` | Redacted history and file scan | Security review | Redacted reachable-history scan found zero matches. | TODO Lead repeats immediately before publication. |
| Incognito live link | Production link in `README.md` | GET and fresh Chromium context | Public HTTP and browser | HTTP 200 and the Twiggy page rendered in a clean browser context. | TODO Owner checks incognito login, guest ordering and keeping the link up. |
| README setup, env example, login, feature status, AI log | `README.md`, `log/` | Follow setup and smoke commands | Docs review | Documented setup, token, feature status and AI usage. | TODO Owner checks external-client setup. |
| Architecture, data model, trade-offs | `ARCHITECTURE.md` | Walkthrough against source | Docs review | Diagram and rules checked against code. | TODO Owner rehearses why confirmation is in code, ask-or-act and an eval failure. |
| Required endpoints and tool names exactly | `src/app/mcp/route.ts`, `src/app/api/eval/token/route.ts`, `src/contract/tools.ts` | Inspector, protocol and schema comparison | Inspector, black box | Token and MCP requests succeeded. Tool listing matched byte for byte. | The ninth tool is `update_cart_item`. |

## Four bonus walkthroughs

| Feature | File | Test and run today | Result | What a person checks |
| --- | --- | --- | --- | --- |
| Speak and read aloud | `src/components/lib/use-voice.ts` | Part C browser suite passed. Unit: `tests/review/group-chat.test.ts` | Browser transcript, playback controls and fallback passed with test fixtures. Server refused spoken approval. | TODO Hear and speak in a supported browser and then tap yes. |
| Hinglish | `src/agent/language.ts`, `src/agent/sentences.ts` | Unit: `tests/agent/extras.test.ts`. Scripted Hinglish order with Gemini. | Wording covered, the Gemini conversation passed on 0227202. | TODO Judge pronunciation and conversational quality. |
| Group link and per-person rules | `src/server/group.ts`, `src/domain/bill.ts` | `tests/blackbox/group.test.ts`, Part C browser suite | Browser and black-box tests passed. | TODO Open the link on a second phone, add a dish and compare both views. |
| Dishes for the time in India | `src/domain/meal.ts`, `src/server/suggestions.ts` | Unit: `tests/server/suggestions.test.ts`. Part C browser suite passed. | Seed-based suggestions and filter checks covered. | TODO Check the time-of-day suggestion on the final live page. |

## Merged code, 23 December, evening

The lead ran every suite again on one build of the merged code with PGlite. These numbers replace the ones of the single branches below.

| Check on 20a0fe6 (app code; the test file and documents came after) | Result |
| --- | --- |
| `npm run lint`, `npm run typecheck`, `npm run build` | exit 0 each |
| `npm test -- --maxWorkers=4` | 609 passed in 40 files |
| `npx playwright test --workers=4` with `SHOTS`, port 3000 | 84 passed, 1.4 minutes, 111 pictures. The run before had 83 of 84: one test found an empty element of Next.js beside the message it looked for. Only the test was changed. |
| `npm run blackbox -- --maxWorkers=1`, port 3003 | 60 passed in 608.78s, with the real ten-minute expiry |
| `tests/hidden` ordering and commerce with the stepped clock, port 3001 | 27 of 27 |
| `tests/hidden/inspector.sh`, port 3001 | legacy and modern: nine tools, one order of 343 rupees placed and tracked in each, 0 schema errors, 13 portability warnings |
| `tests/hidden/account-smoke.mjs`, port 3001 | passed. On the build before it failed with 403, see "Found by the final checks". |
| Tool definitions before the merge and now | the same byte for byte, SHA-256 7da35533... of my dump, f47806a6... of the Inspector's list, which is the value that Codex recorded |

## Build of 0227202, 23 December, night

Lint, typecheck and build exit 0; 660 unit tests in 44 files; 86 UI tests; black box quick 59 of 59, without the ten-minute expiry; 27 of 27 hidden tests; Inspector in both modes; tool definitions with the same SHA-256 f47806a6...; security script 0 FAIL. Output: [log/claude.md](../log/claude.md). Eval: [docs/evals.md](evals.md#the-second-run-with-the-free-model).

## Commands and observations

The runs of this table belong to the branch of Codex before the merge.

| Run | Command | Output |
| --- | --- | --- |
| Unit | `npm test -- --maxWorkers=4` | 520 passed in each of ten sequential runs on the Part A code; the reported intermittent failure did not recur. Final server snapshot: 523 passed across 34 files. [Ten repetitions](../tests/hidden/evidence/unit-four-workers.txt) |
| Build and source gates | `npm ci`, `npm run lint`, `npm run typecheck`, `TWIGGY_DB=pglite npm run build -- --webpack` | Lockfile install, lint, typecheck and production build exited 0 in the isolated workspace snapshot. |
| Ordering and commerce HTTP | `HIDDEN_CLOCK_FILE=/tmp/twiggy-codex-clock node --test --test-concurrency=1 tests/hidden/ordering.test.mjs tests/hidden/commerce.test.mjs` | 27/27. The clock advanced the expiration and lifecycle tests. [Full output](../tests/hidden/evidence/network-ordering.txt) |
| Full black-box suite | `BASE_URL=http://127.0.0.1:3001 npm run blackbox -- --maxWorkers=1` | 60/60 in 607.34 seconds, including the real ten-minute expiration. [Full output](../tests/hidden/evidence/blackbox.txt) |
| Browser | `UI_URL=http://127.0.0.1:3001 npm run test:ui -- --workers=1 tests/ui/part-c.spec.ts tests/ui/chat-stream.spec.ts` | 6/6 in 11.5 seconds on the merged Foundation baseline. Test fixtures drive speech and chat streams. Host and friend used separate browser contexts. [Full output](../tests/hidden/evidence/browser.txt) |
| Inspector | `bash tests/hidden/inspector.sh` | Both modes listed nine tools and placed and tracked one ₹343 order. Legacy sent six `initialize` requests; modern sent none. Inspector reported zero schema errors and 13 portability warnings. [Methods and results](../tests/hidden/evidence/inspector.txt) |
| Tool listing | `cmp /tmp/twiggy-codex-schema-before.json /tmp/twiggy-codex-schema-after.json` | Exit 0. Both saved Inspector lists had SHA-256 `f47806a6623a00b5881410debd2fb5660cc721d8b940fb1333e0772a737fb216`. The baseline contract files were unchanged from the Foundation merge through `7b5ad9b`. |
| HTTP and account | `node tests/hidden/account-smoke.mjs` | 200 on homepage, signup, sign-in, authenticated profile and cart. Six guarded reads returned 401 without a login. Bad quantity returned 400. Login limiter returned 429 after two rejected sign-ins. [Output](../tests/hidden/evidence/account.txt) |
| Archives | `node_modules/.bin/tsx evals/regrade.ts evals/runs/*/report.json` | Reproduced sample successes 24 → 31, 24 → 34 and 28 → 31. Scripted successes remained 8, 7 and 6. No grade change in this round. |
| Hosted homepage | Read-only HTTPS GET and fresh Playwright Chromium context | HTTP 200 for the deployed homepage. The page rendered in the fresh profile with writes blocked. TODO Live ordering and final-branch verification after deployment. |

For the ETA check, R001 is at (13.04221, 77.61355) and the mean of the city's 20 entries is (12.9680135, 77.587095). The straight-line distance is 8.73397 km. Applying 1.3 × 60/25 gives 27.24998 minutes, rounded up to 28. D0001 requires 10 minutes of preparation, so the test checks a 38-minute arrival estimate and rejects that same dish from the result when the cap is 37. Its ₹343 price and the restaurant's 4.7 rating each get their own cutoff check.

### Security review

The source scan used `python3 -I <security-check>/check.py <tracked-file-snapshot> --offline`. It covered 199 code files and 29 routes. It returned zero FAIL and two LOOK. The runtime evidence below uses ordinary authenticated and unauthenticated requests against the isolated production build. This is a source and local integration review. A human review remains a launch task for real customers.

| Point | Result | Evidence and action |
| --- | --- | --- |
| 1. Keys | Scan clear | `gitleaks git --redact=100` found zero matches. The snapshot scan also passed. |
| 2. Authentication | Local HTTP checked | Signup, sign-in and an HttpOnly, SameSite=Lax session cookie worked over loopback. TODO Lead verifies Secure cookies on the merged HTTPS site. |
| 3. Environment | LOOK resolved in scope | `BASE_URL` and `BLACKBOX_URL` serve test runners. Next defines `NEXT_PHASE`. The template describes the npm scripts' local `TWIGGY_DB` switch. The scan ran without runtime credential files. |
| 4. User access | Checked | Two-account order, confirmation and menu tests showed owner-only results. Profile reads during cart writes now happen after the cart lock. |
| 5. Admin | Source checked | The source scan found no admin route. |
| 6. Input | Checked | The HTTP quantity refused with 400. The MCP suite checked numeric text and schema rejection for malformed input. |
| 7. Rate limiting | Local HTTP checked | The local production login flow returned 429 after two rejected attempts following one valid sign-in. Unit tests cover test-token and per-user chat limits. TODO Lead checks cost and durable quota policy before real traffic. |
| 8. XSS | Source checked | Static scan found no raw user-controlled HTML sink. Group data and the seeded description tests also cover what reaches the model. |
| 9. API guards | LOOK explained | The flagged handlers use `userRoute`, validated friend keys, or the intentional public link join/token routes. Six unauthenticated reads refused with 401. Group and order tests check ownership on the write paths. |
| 10. Error details | Checked | A forced local service failure returned a generic refusal and emitted a fixed log message. Checkout errors and provider logs avoid raw exception objects in the reviewed paths. On 380894c the driver callback also uses `kindOf`. Its runtime behavior on Neon remains unverified. |
| 11. CORS | Source checked | No credentialed wildcard rule was found by the source scan. TODO Recheck deployed origin behavior after merge. |
| 12. Exposed files | Source checked | Next serves published assets from `public`; the scanner found no route serving arbitrary project files. |
| 13. Dependencies | Four moderate | Registry audit reported `drizzle-kit`, `@esbuild-kit/esm-loader`, `@esbuild-kit/core-utils` and their affected `esbuild` dependency. It returned zero high or critical. `npm ls --omit=dev` still shows the chain through Better Auth's dependency tree. The advisory concerns the esbuild development server. The release commands run Next.js. TODO Lead reviews the lockfile with a supported upgrade path. [Advisory](https://github.com/advisories/GHSA-67mh-4wv8-2f99) |
| 14. Headers | Local HTTP checked | CSP with `frame-ancestors 'none'`, `X-Frame-Options: DENY` and `X-Content-Type-Options: nosniff` were present. TODO Lead checks HTTPS headers on the merged release. |
| 15. Password storage | Source checked | Better Auth owns password hashing. Bearer and confirmation secrets use library-provided random bytes and are stored by hash. |
| 16. Password rules | Source checked | Signup enforces a minimum of eight characters. TODO Review common-password screening before opening public accounts. |

## Frozen review of `380894c`, 24 December

The build used only tracked files, PGlite on port 3001 and empty provider keys. The app, scripts, package manifest and catalogue match `0227202`. The commands below distinguish existing suites from independent review regressions. See [Codex findings](../log/codex.md#review-of-380894c-24-december-2026-brief-save-36) for the failing behavior and tests.

| Check | Result |
| --- | --- |
| `npm run lint`, `npm run typecheck`, `npm run build -- --webpack` | Exit 0 each on the reviewed sources. The first worktree typecheck also picked up an old ignored `build/` snapshot and exited 2. Typecheck exited 0 in a clean tracked-file snapshot, including the new review tests. The production build also used a clean snapshot. |
| `npm test -- --maxWorkers=4` | 679 passed and 11 failed in 48 files. The failures were in the three independent ordering/receipt review files. Targeted eval, auth and fault checks passed 44/44. |
| `npm run test:ui -- --workers=1` | 85 passed, one host-and-friend journey failed on both runs, and three picture-only cases skipped. Its chosen restaurant R109 has no Jain dish, and the fixture expects a line for the Jain participant even when no add button exists. |
| Independent browser bill checks, one worker | 2 failed. The older manual receipt placed a dairy dish after the chat recorded a dairy allergy. The pending preview displayed ₹544 with the old ₹272 check. |
| `BLACKBOX_QUICK=1 npm run blackbox -- --maxWorkers=1` | 59 passed. The real ten-minute expiration case was skipped. |
| Account smoke, demo account and logging | Account smoke passed. Four supported auth operations succeeded and closed account routes returned 404. The collision test failed because the demo script overwrote a profile when its password matched. Existing fault redaction tests passed. Offline security scan reported zero FAIL and two LOOK categories. Redacted Git scan found zero leaks in 138 commits. |
| `tests/hidden/inspector.sh` | Both protocol modes listed nine tools, placed a ₹343 order and tracked it. Zero schema errors and 13 portability warnings. The schema dump matched the earlier Inspector dump byte for byte, SHA-256 `f47806a6623a00b5881410debd2fb5660cc721d8b940fb1333e0772a737fb216`. |
| 500-character confirmation check | Repeated Hinglish with a rejected last word returned false. With the parser warmed before 1,000 measurements, the median was 0.037 ms, P95 was 0.046 ms, and the slowest measured call was 0.860 ms. |
| Offline eval replay | Replayed all five archived runs. `0227202` was 30/40 sample and 8/8 scripted with the previous grader, and 31/40 and 8/8 after the wording correction for intent 3. The independent check covered 38 receipts and 30 saved orders, with zero unapproved orders and zero diet, labelled allergy or budget breaches. [Before and after for each run](../evals/regrade.md#review-of-the-23-december-gemini-reports) |
| `tests/hidden` ordering and commerce, controlled clock | 27/27. This includes confirmation expiry and the complete order-status stream on the test clock. |

## Second frozen review of `1cef1f0`, 24 December

The production build is the exact frozen checkout at `1cef1f0`, with the same application tree as the archived Haiku run on `0a7e13a`. The server used PGlite on port 3001 with both provider keys empty. Lint, typecheck and unit tests include the new review tests and grader changes in a clean clone. [Findings, earlier faults and document audit](../log/codex.md#second-review-of-1cef1f0-24-december-2026-brief-save-39)

| Check | This build |
| --- | --- |
| Fresh setup | Node 22.23.1. `npm ci`, the README’s default `TWIGGY_DB=pglite npm run build` and the documented production start succeeded. The local homepage returned 200. |
| Static checks | `npm run lint` and `npm run typecheck` each exited 0. |
| Unit and review | 803 passed and 19 expected failures across 55 files in 34.34 s. Fourteen expected cases are newly reproduced probes. The other five are already tracked in STATE. |
| Browser | 91 passed and three picture-only cases skipped, with one browser worker. The two independent browser cases produced one pass and one expected failure. |
| Full HTTP and MCP black box | 60/60 across nine files in 608.89 s. This includes the real ten-minute expiry. |
| Independent ordering and commerce | 27/27 in 26.62 s on the test clock, including expiry and the full lifecycle stream. |
| Inspector | The README’s CLI listing worked. Legacy and modern each listed nine tools and placed and tracked the ₹343 test order. Each reported zero schema errors and 13 portability warnings. The modern tool listing SHA-256 was `f47806a6623a00b5881410debd2fb5660cc721d8b940fb1333e0772a737fb216`, identical to the recorded baseline. |
| Accounts | Account smoke and both access probes passed. Unauthenticated reads returned 401, the login limiter returned 429 after two rejected sign-ins following a valid sign-in, and local signup and profile writes worked. Both demo setup runs worked with `DEMO_URL` pointing to port 3001. |
| Historical Haiku, same app code | 30/40 original sample, 34/40 independently regraded, 8/8 scripted, zero recorded violations and zero orders without a yes. Sample mean 3.075 tools, median 4.508 s, P95 7.487 s. Scripted mean 6.25 tools, median 8.751 s, P95 9.503 s. Model accounting totals ₹12.4854, rounded to ₹12.49. The archived balance measurement was ₹12.54. [All six archives](../evals/regrade.md#review-of-the-24-december-haiku-report) |
| Independent app regressions | Wrong-bill approval after a lassi question, continued use of a refused bill, loss of total caps on fresh manual previews, substitute consent, unexpected quantity edits, a later yes missing the no-model path, and false cut-off wording after the checkout response is lost. [Failing behaviors and controls](../log/codex.md#second-review-of-1cef1f0-24-december-2026-brief-save-39) |

The hosted link, Neon, an external assistant connection, live-provider behavior, human language quality and physical devices were outside this local run. The live verification tasks above remain open.
