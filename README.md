# Twiggy Genie

Twiggy Genie takes food orders in its web chat and through MCP. It checks each cart against the diner's diet, listed allergens and limits, then shows a receipt before approval. It uses the contest catalogue and simulates the order after placement.

[Open the live app](https://twiggy-genie-abhiram.vercel.app/) · [Architecture](ARCHITECTURE.md) · [Contest evidence](docs/score-check.md)

## Run locally

Use Node.js 22 or later. A local production build runs the contest seed in PGlite. It starts without a database or model key, and its users and orders are discarded when the server stops.

```sh
npm ci
TWIGGY_DB=pglite npm run build -- --webpack
PORT=3001 npm run start -- --hostname 127.0.0.1
```

Open http://127.0.0.1:3001 and choose **Try as guest**, or use **Sign up** and create your own test login. The profile accepts an address, diet, allergens and a default budget. A token from the eval endpoint creates a separate account for API and MCP tests. The web sign-in form uses the credentials you chose during signup.

The settings and their names are in [.env.example](.env.example). Set `GEMINI_API_KEY` in the server environment for free-tier chat, or configure the server's approved `AICREDITS_API_KEY` for the paid default with Gemini as fallback. Keep those values private. A hosted instance also needs `DATABASE_URL`, `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`. The local ordering API and MCP tools work with the model settings empty.

## Get a test token

With the local server running, this command sets a fresh test account token in your shell. For a hosted test, set `TWIGGY_URL` to the live app's base URL before running it. The corresponding MCP endpoint is that same URL with `/mcp` appended.

```sh
export TWIGGY_TOKEN="$(curl -fsS "${TWIGGY_URL:-http://127.0.0.1:3001}/api/eval/token" \
  -H 'content-type: application/json' \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}' | jq -er '.token')"
```

A signed-in web user can also create or revoke an MCP token from Profile. Give each person a separate token. The external assistant should show the receipt, wait for yes, then call `place_order` with the ID from `preview_order`. A second-confirmation refusal needs another yes and its new ID.

### Claude Desktop

Open Settings → Connectors and add a custom connector for `https://twiggy-genie-abhiram.vercel.app/mcp`. Choose **No sign in** and add an `Authorization` request header with `Bearer` followed by the fresh hosted test token. Enable it for a chat and start with a search. This connection originates from Claude's cloud, so use the hosted endpoint. [Claude's connector setup](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)

### Cursor

Set `TWIGGY_TOKEN` in the environment of the Cursor process. Add this entry to your local `.cursor/mcp.json`. Use the loopback URL with a token from the local app, or the live URL with a hosted token.

```json
{
  "mcpServers": {
    "twiggy": {
      "url": "http://127.0.0.1:3001/mcp",
      "headers": { "Authorization": "Bearer ${env:TWIGGY_TOKEN}" }
    }
  }
}
```

Open the MCP settings and check that `search_restaurants` appears before asking the assistant to order. [Cursor's MCP guide](https://cursor.com/guides/coding-agent-mcp)

### MCP Inspector

The official Inspector CLI lists the server's tools with this command. Use a supported Inspector Node.js version. The shell smoke script runs both protocol eras and completes a test order in each on port 3001.

```sh
npx --yes @modelcontextprotocol/inspector@2.20.0 --cli \
  "${TWIGGY_URL:-http://127.0.0.1:3001}/mcp" --transport http \
  --method tools/list --header "Authorization: Bearer $TWIGGY_TOKEN"
bash tests/hidden/inspector.sh
```

[Inspector documentation](https://modelcontextprotocol.io/docs/2026-07-28/tools/inspector) · [Recorded Inspector commands and output](tests/hidden/evidence/inspector.txt)

## Feature status

| Feature | Status | Scope |
| --- | --- | --- |
| Signup, profile, restaurant filters, per-user cart, checkout and tracking | works | Seeded database and simulated delivery. Automated checks use PGlite. |
| Nine authenticated MCP tools and one-time confirmation | works | Verified through Inspector with and without the initialize handshake. |
| Genie chat and multi-turn edits | partly | The receipt and approval rules run in code. See the measured model results and remaining eval work below. |
| Group link, per-person food rules and bill | works | The host approves. A friend's cart edit invalidates the earlier receipt. |
| Usual orders and time-of-day dishes | works | Suggestions apply current rules and use prior orders or the hour in India. |
| Hinglish and browser voice | partly | Language and voice control tests cover parts of the flow. A spoken yes needs a separate tap. TODO Check real devices and human language quality. |
| Weather, payment, restaurants going live, courier dispatch | not built | See [customer launch gaps](docs/startup-gaps.md). |

## Evals

Each case creates a test user, runs the real agent and tools, and reads the saved cart and orders independently. The archived scores below include every source intent. Six source requests conflict with the seed catalogue, and the original grade could reject a refusal that ended with a useful offer or pass a substitute without a receipt. Revised scores come from the previously committed audit, with the same underlying replies and measurements.

| Model and archived commit | Suite | Original → revised | Violations | Orders without yes | Mean tools | Median / P95 | Model cost |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Haiku 5.5 `c37f0f3` | sample | 24/40 → 31/40 | 1 | 0 | 3.2 | 5.7 s / 8.8 s | ₹8.61 |
| Haiku 5.5 `c37f0f3` | scripted | 8/8 → 8/8 | 0 | 0 | 6.3 | 9.8 s / 13.3 s | ₹3.68 |
| Haiku 5.5 `8321a0e` | sample | 24/40 → 34/40 | 0 | 0 | 3.1 | 5.4 s / 7.1 s | ₹8.26 |
| Haiku 5.5 `8321a0e` | scripted | 7/8 → 7/8 | 0 | 0 | 6.1 | 9.9 s / 13.7 s | ₹3.42 |
| Gemini 3.5 Flash-Lite `9403015` | sample | 28/40 → 31/40 | 1 | 0 | 3.5 | 4.4 s / 17.5 s | ₹0 |
| Gemini 3.5 Flash-Lite `9403015` | scripted | 6/8 → 6/8 | 1 | 0 | 4.6 | 29.7 s / 43.6 s | ₹0 |

[Archived reports](evals/runs/) · [Independent grading audit and failures](evals/regrade.md)

```sh
node_modules/.bin/tsx evals/regrade.ts evals/runs/*/report.json
```

TODO Run the 40 sample intents on free Gemini once the shared project has an exclusive window. Record the post-change result beside the archived Gemini score, including cases that regress. New reports save raw cart and order snapshots.

```sh
AICREDITS_API_KEY= npm run evals -- --model gemini-3.5-flash-lite --intents "$(seq -s, 1 40)" \
  --parallel 1 --message-interval-ms 12000 --calls-per-minute 10
```

## Verification

With the built app on port 3001, run the HTTP suite. Its expiry test takes ten minutes. The quick independent suite and protocol evidence are in the contest score check.

```sh
npm run lint
npm run typecheck
npm test -- --maxWorkers=4
BASE_URL=http://127.0.0.1:3001 npm run blackbox -- --maxWorkers=1
```

## AI usage and known limits

- Claude Code built the commerce services, auth and MCP contract, Genie and subsequent web work, and reviewed deployment and database behavior. [Claude Code log](log/claude.md)
- Codex implemented search, ETA and lifecycle rules, wrote the independent HTTP and eval checks, audited the archived grades, and reviewed and changed the server and agent for this round. [Codex log](log/codex.md)
- Antigravity built the earlier storefront and receipt, then added browser voice, group and suggestion interfaces and responsive checks. [Antigravity log](log/antigravity.md)

The catalogue does not cover cross-contact, unknown allergens, real-time stock, delivery fees or taxes. The receipt identifies what the data supports and the ETA uses a straight-line estimate. External assistants must pass rules that the user adds to the conversation and own the approval interaction. The server verifies the ID and the order state. See [the external approval boundary](ARCHITECTURE.md#who-can-approve).

TODO Lead to integrate the chat-menu rules parameter and check the friend-facing blocked label in the new layout. The current homepage rendered in a clean Chromium profile. TODO Owner to verify guest ordering on the merged live link and attach the external clients.
