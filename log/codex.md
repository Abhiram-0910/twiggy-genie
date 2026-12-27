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
