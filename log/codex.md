# Codex round 82

## Assistant sign-in

OAuth source is in `0b4f3d1`. The real Inspector and Claude Code browser harness is in `c6c906c`. The lead can merge the line through the integration commit to get the migration in sequence after the kitchen schema.

- Packages to merge in `package.json` and lockfile are `@better-auth/mcp`, `@better-auth/cimd`, and `@better-auth/oauth-provider`, all `1.7.31`. Better Auth stays at its installed version.
- On the combined branch `0008_assistant_oauth.sql` adds `oauth_access_token`, `oauth_client`, `oauth_client_assertion`, `oauth_client_resource`, `oauth_consent`, `oauth_refresh_token`, `oauth_resource`, and `oauth_revocation`. Register, authorize, token and consent are the exposed OAuth operations. The two discovery documents advertise the canonical `BETTER_AUTH_URL` MCP resource.
- Opaque OAuth tokens are checked against the live connection and account reset generations at `/mcp`. The evaluation token and existing profile keys still use the existing paths. Phone and browser visitors who ask for HTML at `/mcp` are redirected to `/assistants`.

| Command in the port 3001 lock | Observed outcome |
| --- | --- |
| `node tests/review/round82-oauth-browser.mjs` | Official SDK and Chromium exercised sign-up, existing login, consent and cancel. One ₹343 order, nine tools, isolated carts, foreign confirmation refused, old code and refresh refused, individual disconnect enforced. |
| `node tests/review/round82-oauth-clients.mjs` | Inspector 2.20.0 signed in through dynamic registration and listed nine tools. Claude Code 2.1.358 signed in through CIMD and reported connected after a header-free `claude mcp add --transport http`. |
| `npm test -- --maxWorkers=2 tests/review/round82-oauth.test.ts tests/server/mcp.test.ts tests/server/reset.test.ts tests/db/fingerprint.test.ts` | 57 passed and one failed. The password reset ended existing keys and OAuth access and refresh. The unchanged historical fingerprint assertion hard-codes the four prior new tables and also received the eight OAuth tables. |
| `python3 -I ~/.agents/skills/security-check/check.py "$PWD" --url http://127.0.0.1:3001 --login /api/auth/sign-in/email` | Production PGlite build. Zero FAIL and five LOOK categories. Login was blocked after three wrong tries. |
| `gitleaks git --staged --redact --no-banner` | No leaks in the staged OAuth changes. |
| `claude.ai` and Claude Desktop on the deployed link | NOT RUN. |

### Security-check follow-up

The history scan matched two fixture connection strings at `fixture.invalid` in a simulated database failure test. The example environment omits test or framework variables `BASE_URL`, `BLACKBOX_URL`, `NEXT_PHASE`, and local selector `TWIGGY_DB`. The tiffin map marker uses a static SVG literal. The assistant disconnect endpoint uses the session guard and a user-scoped query. The existing four moderate development dependency advisories are unchanged in the audit count. The check was local application verification. This was not an independent professional security assessment.

References [MCP authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization), [Claude connectors](https://claude.com/docs/connectors/building/authentication.md), [Better Auth MCP](https://better-auth.com/docs/plugins/mcp).

## Order cases API for the lead and pages

`openOrderCase(userId, orderId, report)` is in `src/server/order-cases.ts`. It validates the same report from the HTTP route and the chat, and returns the public case with `case.says` ready for display. The case decides from the frozen bill and actual order clock. The user row serializes the 30-day limit, and the order row serializes decisions for portions.

- `GET/POST /api/orders/{id}/cases` lists or opens cases.
- `GET /api/cases/{id}` reads one case. `POST /api/cases/{id}/disagree` takes an empty body and opens its handoff file immediately.
- A reply for Rule 5 or a case with a person includes `file` with `receipt`, `approved_at`, `placed_at`, `status_history`, `kitchen_requests`, `choice`, `report`, `first_decision`, and `notice`. The notice says the demo has no support team.
- `POST /api/orders/{id}/feedback` takes an empty body for “Everything came as asked.”
- `GET /api/restaurants/{id}/kitchen-record` returns `{ ok: true, record }`. The record is null until three delivered orders have responses. Display “from orders in this demo”. Counts are separate from the catalog rating and sorting.

The India emergency number on Rule 5 was verified with the [Ministry of Home Affairs](https://www.mha.gov.in/emergency-response-support-system-erss/).

## Independent rules judge

`npm run evals:rules` is in `4216003`. The full run used `65bcb8f`, seed 82, PGlite and zero model calls. It took 191.4 seconds inside the shared heavy-job lock.

| Measure for README and /evals | Count |
| --- | ---: |
| Carts | 10,000 |
| MCP calls | 49,594 |
| Refusals | 19,516 |
| Second confirmation requests within the refusals | 2,945 |
| Simulated orders | 5,945 |
| Forbidden operation allowed | 0 |
| Allowed operation refused | 0 |
| Disagreements | 0 |

Command `flock ~/.cache/twiggy-heavy.lock bash -c 'timeout 595s npm run evals:rules -- --seed 82'`. The four tools were called through MCP. The leading safety numbers count distinct carts. If the program finds a disagreement, its output includes the seed and `--case` number for replay.

Eight promise and complaint expectations are in `evals/promise-cases.ts` at `4216003`. They were written before running the agent and kept separate from the 40 catalogue cases and eight conversational cases. The model run of these eight cases is NOT RUN.

## Cases verification

The case source is `284a1aa`. The integration commit is `65bcb8f`. Migration `0009_order_cases.sql` adds `order_case` and `delivery_feedback` after the lead’s `0007` and `0008`.

- `npm test -- --maxWorkers=2 tests/review/round82-cases.test.ts tests/review/round82-oauth.test.ts tests/server/kitchen.test.ts tests/server/mcp.test.ts tests/server/reset.test.ts` ran inside the shared lock and passed 85 tests. Cases used the lead’s kitchen clock for both a kitchen acceptance and a refusal followed by Cook it.
- The production build and port 3001 probe opened a real order, advanced the local test clock, and sent two simultaneous Rule 3 reports. Both returned the same ₹343 case. I disagree returned the original words, frozen bill, approval time, kitchen answer and delivery history. Anonymous and foreign-user calls returned 401 and 404.
- `security-check/check.py` on the production build reported zero FAIL and the same five LOOK categories as for OAuth. The case routes use the existing authenticated route guard and user-scoped case and order queries. The public kitchen record returns aggregate counts only.

## Release handoff

The lead’s follow-up OAuth review remains open beyond the implementation verified in this branch. The priority items are preserving guest rules through onboarding, the ten-minute signed page and code window, the 30-second refresh retry window, and registration validation. The initial local SDK, Inspector and Claude Code results above describe the committed behavior.

The last look requires the lead’s `LAST LOOK PLEASE 2` and the candidate commit. It is NOT RUN as of this handoff.

### Final local checks

- `npm run typecheck`, `npm run lint`, the production build and `git diff --check` exited 0.
- The locked full `npm test -- --maxWorkers=2` recorded 3,159 passed, 17 expected failures, one failed migration assertion, and two suites blocked by sandbox restrictions.
- The locked rerun `npm test -- --maxWorkers=2 tests/web/timed-fetch.test.ts tests/web/words.test.ts` with loopback and subprocess access passed all 16 tests.
- The remaining fingerprint assertion at `tests/db/fingerprint.test.ts:32` expects a fixed list of table names. Its output shows the two new case tables as empty additions. The test remained as supplied by the lead.
- `gitleaks git --log-opts='185c57f..HEAD' --redact --no-banner` scanned 19 commits and reported zero leaks.
