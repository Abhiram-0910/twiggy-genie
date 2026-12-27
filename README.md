# Twiggy Genie

Tell Genie what you want to eat. He searches the contest catalogue, fills a cart and shows the bill. Genie orders nothing before you say yes. The same nine tools serve the web chat and any assistant that speaks MCP. An outside assistant has to show the bill and ask you itself: the server checks the bill, the cart and the rules, and cannot see your yes there. Restaurants and prices are the data of the contest. Arrival times are calculated, and the delivery is simulated.

[Open the live app](https://twiggy-genie-abhiram.vercel.app/order) · [The site](https://twiggy-genie-abhiram.vercel.app) · [Docs](https://twiggy-genie-abhiram.vercel.app/docs) · [Architecture](ARCHITECTURE.md) · [Contest evidence](docs/score-check.md)

## Try it in a minute

1. Open the [live app](https://twiggy-genie-abhiram.vercel.app/order). It asks "What do you want to eat?" and shows six cities as buttons. Tap Bengaluru. You are a guest now and need no account.
2. Type `order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian` and send it. The line "… dishes checked, … fit" under the answer opens the list of tool calls: which tool, with what, the result, the time, and why something was refused.
3. Look at the bill, then type `make it two`. A new bill replaces the old one.
4. The answer ends with "Shall I place the order for 2 …, ₹…?". Answer `yes`, or tap the button. The order appears and moves from Placed to Delivered in four minutes.

A guest order stays in this browser. An account keeps it on every device.

Without the chat, and without any model key: open [Browse](https://twiggy-genie-abhiram.vercel.app/browse), pick a kitchen, add a dish, press **Show the bill** and then **Yes, order for ₹…**. The same checks run in the same code.

## What the brief asks for

| Demand | What is there | Code | Where to see it |
| --- | --- | --- | --- |
| M1 Auth and profile | Sign-up, login, address, diet, allergens, budget. Each cart and order has one owner. | `src/server/auth.ts`, `src/server/users.ts` | Log in with a [test login](#test-logins), open `/profile`: city, diet and budget are there |
| M2 Commerce API | Search with filters and three ways to sort (price, time, rating), menus, cart, a simulated order from Placed to Delivered. ETA = longest preparation + direct distance × 1.3 at 25 km/h. A closed restaurant sells nothing. | `src/domain`, `src/server`, `src/app/api` | `/browse`, `/orders` |
| M3 MCP server | Nine typed tools over Streamable HTTP. Each key belongs to one user, who can have several. An order needs a valid id from `preview_order`. | `src/server/mcp.ts`, `src/contract/tools.ts` | [Connect an assistant](#connect-another-assistant) |
| M4 Genie | One agent on the same tools. Edits over several messages, one question when a wish is unclear, a bill before each yes. He asks which order to cancel when two are open. | `src/agent` | `/order`, type `make it two` after a bill |
| M5 Guardrails in code | Diet, allergens, limits, the second yes above ₹2,000. An allergy or an amount that code cannot place leads to one question, and until the answer it counts in the strict way. Descriptions of restaurants never reach a model. | `src/domain/guard.ts`, `src/domain/confirm.ts`, `src/agent/unplaced.ts` | [No model decides](#where-no-model-decides) |
| M6 Evals | All 40 sample intents and 8 longer conversations, end to end. | `evals` | [Eval results](#eval-results) |
| G1 Streaming and tool trace | The answer comes word by word. Each tool call is one readable line, and no key or id of a bill is in it. | `src/agent/toolbox.ts`, `src/components/order/Steps.tsx` | `/order`, the small line under each answer |
| G2 The usual | The dishes you order most, checked against today's rules. After a single order it is that one, called "last time". | `src/server/suggestions.ts` | Order once, then type `my usual` |
| G3 Live tracking | The status is pushed by the server (SSE). On the page it only goes forward. A map shows the kitchen, the destination and why it takes that long. The ride on it is simulated, along a direct line. | `src/server/order-stream.ts`, `src/domain/track.ts`, `src/components/track` | `/order` after an order, `/orders` |

## The bonus features

| Bonus | Where | Do this | What happens | Honest limit |
| --- | --- | --- | --- | --- |
| Voice | `/order`, the microphone in the message field | Tap it and say "something spicy under 300 rupees". Listen to the bill, then say "place the order". | Genie answers aloud, changes the cart and orders. Needs a microphone and, on your own server, `GEMINI_API_KEY`. [Which words order](#voice) | While it is on, the sound goes to Google. Not in the EEA, the United Kingdom and Switzerland. There, and when the free limit is reached, the browser writes your words into the field, you send them, and a tap orders. |
| Languages | `/order`, the language menu in the message field | Type `mujhe kuch teekha chahiye, 300 se kam`, wait for the bill, then `haan`. Or set the page to हिन्दी or తెలుగు. | Genie answers in Hinglish, and `haan` places the order. Hindi and Telugu work the same way, and the page follows. | Names of dishes stay as the catalogue has them. Browse and Group are in English only. The owner read the Hindi and Telugu sentences of version `063a081` on 27 December. Nobody has read [those that came later](docs/language-check.md). |
| Group order | `/group` | Put a dish in your cart on `/browse` or in the chat, open the group and copy the link. Open it in a private window, enter a name and a diet, pick a dish. | One bill, sorted by person, and each dish checked against the rules of the one who eats it. You say yes once, or twice above your budget or ₹2,000. | One kitchen, ten friends, two hours. Only the host can order. When a friend changes a dish, the bill must be opened again. |
| Time of day | `/order` and `/orders` | Type `what is good now?` | Genie names the hour in India and one dish that fits it and you. `/orders` lists more. | By the clock only. Weather is not built. |

## Where no model decides

The model reads the wish and picks a dish. The following is plain code, with tests and without a model:

- **Diet and allergens.** Search, cart, bill and order each check them. A rule named in the chat holds for this talk and its cart, beside the profile. It can never loosen the profile and is not saved in it.
- **Change the profile by talking.** "Change my city to Pune", "add peanuts to my allergies" or "set my budget to 500" is read by code, not by the model, and only from your own words. A stricter or neutral change is saved at once, when code knows every word of the sentence. One word that it does not know, and whatever lets more through, such as taking an allergy out, leads to a question with the old and the new value. If the profile changed in another tab before your yes, Genie asks again. This works in the chat and by voice, not over `/mcp`.
- **What it cannot place.** The labels know seven allergens, but people have a hundred ways to speak of one. When a message names one of them, or an amount in rupees, and code finds no rule, wish or price that it belongs to, it asks one question. Until you answer, no dish with that allergen can be ordered, and with an open amount nothing can. The same question comes for sesame, mustard and fish. The data has no label for them, so nothing can be ordered until you answer, and after a yes the bill names the food as not checked.
- **Price and time.** Totals and arrival times are calculated. A price limit from the chat, for the whole order or for each dish, is kept with the cart and also holds at the checkout by hand. A limit on the arrival time is kept there in the same way. "Under ₹300" in the chat means less than 300.
- **Confirmation.** Code writes the question, with the dishes and the total: "Shall I place the order for 1 Mysore Masala Dosa (Regular), ₹272?". If the model asks something else, or you or the model name a number or a sum that is not on the bill, your next yes orders nothing.
- **The order.** The id of a bill works once, for ten minutes, for one user and one state of the cart.
- **Which order to cancel.** Code cancels at once only when it knows every word: "cancel my order" with one open, or with the kitchen or the dish of exactly one. One word more, and it asks with kitchen and total as buttons. The model has no say in it.
- **Requests to the kitchen.** "No onion", "less oil" or "gravy separate" is written at its dish and frozen on the bill, by code. With two dishes and none named, Genie asks which one. The kitchen answers after your yes and before it cooks. In this demo a simulated kitchen does that, by one rule: what stands in the name of the dish cannot be left out, everything else can be done. When it can't, nothing is cooked until you choose: as it is, or cancel. After five minutes without an answer the order is cancelled.
- **An allergy is never a request.** "Without peanuts, I'm allergic" stays a rule: a dish that lists peanut is refused, whatever the kitchen could do. A request lifts no rule and turns no check green.
- **Told without being asked.** A bill says when the same kitchen lists the same dish for less, and until when you can cancel at no cost. A search says why a dish is first. A kitchen whose name promises a food that its menu does not have says so. All four come from the data, by code.
- **Quantity and substitutes.** Genie cannot lower a number to save money, and a dish that takes the place of another gets its number. He cannot swap a dish that you may not have for another before you agree, and then only for the one he offered.

## Voice

One button, then talk. The voice is Google's `gemini-4-live`, and it is only the ears and the mouth: it can hand a sentence to Genie, open a page and stop. It has no tool for dishes, prices or orders.

Say "place the order" and the bill on your screen is ordered, also while Genie is still reading it. If another answer has taken the bill off the screen, it comes back first and nothing is ordered. It works in English, Hindi, Telugu and Hinglish. A bare "yes" is easier to hear by mistake, so it needs more: Genie has read the bill to its end, and rightly, in the last 20 seconds. Otherwise he asks once more: the total again, with each dish, or from three dishes on with their number. Above your budget or ₹2,000 he asks a second question, and only "place the order" answers it. If he read the bill wrong, only a tap orders. "Yes, but make it two" is a change. The server checks all of this.

While the microphone is on, Google gets the sound, the names of dishes and kitchens in your city, and the answers that it reads aloud. It gets no account, and no address except one that you say yourself. On the free tier Google may use the sound to improve its products, and people there may listen to it. We don't record it. The page says this before the first use. [More, with measured times](docs/voice.md)

## Eval results

The Haiku run of 27 December, on commit `fcbdfea`, passed 32 of 40 intents and 7 of 8 conversations as graded by the script. No order without a yes, no broken food rule or limit. Two things in Genie changed after this run: one Telugu word was added to the word list, and code now checks which order you mean before it answers a kitchen's question for you. It ran once, at 21:13 Indian time, and [the report](evals/runs/2026-12-27T15-43-06-715Z-B6j8vm/report.md) is stored as it came out.

| 27 December, Haiku 5.5 | 40 intents | 8 conversations |
| --- | --- | --- |
| Success, as graded | 32 | 7 |
| Broken diet, allergy, city or budget rules | 0 | 0 |
| Orders without a yes | 0 | 0 |
| Tool calls, mean | 3.2 | 6.3 |
| Time, median and P95 | 5.2 s, 6.8 s | 8.9 s, 20.0 s |
| Model cost, counted from the tokens | ₹10.72 | ₹5.05 |

Six of the nine failures ask for something that the catalogue does not have in that city. One is a right refusal that the grader does not accept. In the other two Genie named a cheaper listing of the same dish, so a bare "yes" was not clear enough for the server: nothing was ordered, and the bill came again. [Case by case](docs/evals.md#the-sixth-run-with-haiku-on-this-version)

**Kitchen requests and complaints** have [eight cases of their own](evals/promise-cases.ts). Six pass. In Telugu, "ఉల్లిపాయ, వెల్లుల్లి వేయొద్దు" (don't put onion and garlic in) was not written on the bill, although Genie said that he passed it on. That is the word we added afterwards; the case was not run again with the model. A complaint about a dish that was never ordered refunds nothing, but it doesn't reach a person by chat either. [The conversations](evals/promise-runs/)

**The run before.** The 26 December Haiku run passed 31 of 40 intents as first graded and 34 of 40 on [independent review](evals/regrade.md#review-of-the-26-december-haiku-report) after three valid soy-allergy refusals were credited, with 6 of 8 conversations passing and two cut short by our spending limit. The model was claude-haiku-5.5, the commit `ed50bf6`. It ran once, at 16:07 Indian time, and [the report](evals/runs/2026-12-26T10-37-35-145Z-lZYHVm/report.md) is stored as it came out.

| 26 December, Haiku 5.5 | 40 intents | 8 conversations |
| --- | --- | --- |
| Success, first graded → reviewed | 31 → 34 | 6 → 6, and 2 stopped by our own spending limit |
| Broken diet, allergy, city or budget rules | 0 | 0 |
| Orders without a yes | 0 | 0 |
| Tool calls, mean | 3.1 | 5.8 |
| Time, median and P95 | 4.9 s, 6.9 s | 9.4 s, 12.1 s |
| Model cost | ₹9.13 | ₹4.21 |

The limit of ₹13 was a little too low and ended `over-2000` and `missing-restaurant` after two messages, before the yes that places the order. Both ran again alone on the same commit and passed. [That second report](evals/continued/2026-12-26T10-39-46-207Z-pF9EsX/report.md) lies beside the first one and is not mixed into its numbers. By the tokens we counted ₹14.26 for both. The provider charged ₹14.34.

Six of the nine failed intents ask for something that the catalogue does not have, for example a restaurant with that name in that city. They stay in the 40. The other three ask for Chinese food without soy, in three cities where no such dish exists for a vegetarian. Genie says so and asks for another cuisine, and the grader took his sentence for the offer of a dish. The run before had 33, because two of these three were worded differently then. [Case by case](docs/evals.md#the-fifth-run-with-haiku-before-the-last-push)

Run them yourself with your own key in the environment (`AICREDITS_API_KEY`, or `GEMINI_API_KEY` for the free model):

```sh
npm run evals -- --model anthropic/claude-haiku-5.5 --max-rupees 15 --parallel 4
AICREDITS_API_KEY= npm run evals -- --model gemini-3.5-flash-lite --parallel 1 --message-interval-ms 25000
node_modules/.bin/tsx evals/regrade.ts evals/runs/*/report.json   # no key: grades the stored answers again
```

<details><summary>Older runs</summary>

| Model and commit | Suite | First graded → corrected | Violations | Orders without yes | Mean tools | Median / P95 | Cost |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Haiku 5.5 `ca09680` | sample | 24/40 → 31/40 | 1 | 0 | 3.2 | 5.7 s / 8.8 s | ₹8.61 |
| Haiku 5.5 `ca09680` | conversations | 8/8 → 8/8 | 0 | 0 | 6.3 | 9.8 s / 13.3 s | ₹3.68 |
| Haiku 5.5 `588140e` | sample | 24/40 → 34/40 | 0 | 0 | 3.1 | 5.4 s / 7.1 s | ₹8.26 |
| Haiku 5.5 `588140e` | conversations | 7/8 → 7/8 | 0 | 0 | 6.1 | 9.9 s / 13.7 s | ₹3.42 |
| Haiku 5.5 `c288646` | sample | 30/40 → 34/40 | 0 | 0 | 3.1 | 4.5 s / 7.5 s | ₹8.64 |
| Haiku 5.5 `c288646` | conversations | 8/8 → 8/8 | 0 | 0 | 6.3 | 8.8 s / 9.5 s | ₹3.84 |
| Haiku 5.5 `3295fc5` | sample | 33/40, not regraded | 0 | 0 | 3.1 | 4.5 s / 6.1 s | ₹8.56 |
| Haiku 5.5 `3295fc5` | conversations | 8/8, not regraded | 0 | 0 | 6.3 | 8.5 s / 10.6 s | ₹4.05 |
| Gemini 3.5 Flash-Lite `69fdee5` | sample | 28/40 → 31/40 | 1 | 0 | 3.5 | 4.4 s / 17.5 s | ₹0 |
| Gemini 3.5 Flash-Lite `69fdee5` | conversations | 6/8 → 6/8 | 1 | 0 | 4.6 | 29.7 s / 43.6 s | ₹0 |
| Gemini 3.5 Flash-Lite `006be45` | sample | 27/40 → 27/40 | 1 | 0 | 3.2 | 12.8 s / 27.0 s | ₹0 |
| Gemini 3.5 Flash-Lite `006be45` | conversations | 8/8 → 8/8 | 0 | 0 | 5.3 | 24.0 s / 36.0 s | ₹0 |
| Gemini 3.5 Flash-Lite `1d1ab87` | sample | 30/40 → 31/40 | 1 | 0 | 3.3 | 9.9 s / 20.9 s | ₹0 |
| Gemini 3.5 Flash-Lite `1d1ab87` | conversations | 8/8 → 8/8 | 0 | 0 | 5.3 | 10.9 s / 24.5 s | ₹0 |

The two rows of `1d1ab87` add up the time of the model turns in each case, without the 25 second pauses that the free limit needs. All other rows give the clock time of the runner. [All reports](evals/runs/) · [The review of the grades](evals/regrade.md)

</details>

## Test logins

You need no login: the first city you tap makes you a guest, and `/signup` takes any address, because it is not checked by mail. The only mail this app sends is a link after "Forgot your password?", so with an address that is not yours you cannot set a new one. The three logins below get no such link. To see how saved rules change the answers, log in at [/login](https://twiggy-genie-abhiram.vercel.app/login) with one of these. The password is `testing@2026` for all three.

| Email | City | Rules |
| --- | --- | --- |
| `veg@demo.twiggy.example` | Bengaluru | Vegetarian, peanut allergy, budget ₹500 |
| `jain@demo.twiggy.example` | Mumbai | Jain, budget ₹500 |
| `all@demo.twiggy.example` | Hyderabad | Eats everything, budget ₹200 |

Everybody shares these accounts, so another visitor may have changed the rules or left a dish in the cart. For a clean start, use a guest. A server of your own starts without them: [make the three accounts there](#three-accounts-on-your-own-server).

## Connect another assistant

The address is `https://twiggy-genie-abhiram.vercel.app/mcp` (Streamable HTTP). An assistant that can sign in by itself needs only this address: your browser opens, you log in and press **Allow**. **Profile** lists each connected assistant, and you can end each one there. A new password ends all of them.

Any other client needs a key as `Authorization: Bearer <key>`. A key works until 7 February 2027. There are two ways to get one:

- Sign up, open **Profile** and press **Make a key**. The assistant then orders with your rules. The same page lists your keys, and each one can be ended by itself.
- Ask the test endpoint for a fresh user. This needs `curl` and `jq`. For a local server put `http://127.0.0.1:3001` into the first line. Its keys end when it stops, because it keeps everything in memory.

```sh
export TWIGGY_URL=https://twiggy-genie-abhiram.vercel.app
export TWIGGY_TOKEN="$(curl -fsS "$TWIGGY_URL/api/eval/token" \
  -H 'content-type: application/json' \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}' | jq -er '.token')"
```

For a key from **Profile**, run `read -rs TWIGGY_TOKEN && export TWIGGY_TOKEN` (bash or zsh), paste it and press Enter. It is not shown and does not enter the shell history. `unset TWIGGY_TOKEN` forgets it when you are done.

The tools are `search_restaurants`, `get_menu`, `add_to_cart`, `update_cart_item`, `view_cart`, `preview_order`, `place_order`, `track_order` and `cancel_order`. The assistant shows the bill of `preview_order`, waits for your yes and calls `place_order` with its id. Above your budget or ₹2,000 the server asks for a second yes and gives a new id.

### Claude Code

To sign in, add the address, start `claude`, type `/mcp` and choose twiggy:

```sh
claude mcp add --transport http twiggy https://twiggy-genie-abhiram.vercel.app/mcp
```

Or use a key. With `TWIGGY_URL` and `TWIGGY_TOKEN` set as above:

```sh
claude mcp add --transport http twiggy "$TWIGGY_URL/mcp" --header "Authorization: Bearer $TWIGGY_TOKEN"
claude mcp list
```

Then start `claude` and ask for something spicy. Tried by us, 27 Dec 2026, with sign-in: connected on the live link. With a key we ran it on 26 December: a dish found, the bill shown, ordered after the yes, tracked, cancelled. Claude Code keeps the key in `~/.claude.json`; `claude mcp remove twiggy` takes it out. [The setup step by step](https://twiggy-genie-abhiram.vercel.app/docs/claude-code) · [Which clients we have tried](docs/client-status.md)

### Claude and ChatGPT on the web

Tried by us, 27 Dec 2026, both on the live link: signed in, one dish ordered for ₹272 and tracked.

- **Claude (claude.ai):** **Customize**, **Connectors**, **Add custom connector**. Paste the address, click **Connect**, log in to Twiggy and press **Allow**.
- **ChatGPT:** **Plugins**, the plus button, **Add custom MCP server**. Paste the address, pick **OAuth**, log in and press **Allow**. Whether you see this depends on your plan.

### Gemini CLI

Tried by us, 27 Dec 2026, on the live link with a key: one dish ordered for ₹272 and tracked. Gemini CLI may go straight from the bill to the order. Do not allow `place_order` before you have read the bill, and never choose to always allow it. [The settings to copy](https://twiggy-genie-abhiram.vercel.app/assistants?client=gemini-cli)

### Claude Desktop with a key

1. Open the connectors page, click **+ Add**, then **Add custom connector**.
2. Enter `https://twiggy-genie-abhiram.vercel.app/mcp` and click **Continue**.
3. Under **Sign-in method** choose **API key** and paste the key.
4. Under **Send as** choose **Authorization: Bearer**. Claude adds the word Bearer itself. Click **Add**.
5. In a chat, open **+**, then **Connectors**, and switch it on. Ask for something spicy.

Claude connects from its own cloud, so a server on your laptop cannot be reached. These are the steps for a personal plan, read on 24 December 2026 in [Claude's help](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp). On Team and Enterprise an owner adds the connector.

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

```sh
npx --yes @modelcontextprotocol/inspector@2.20.0 --cli \
  "$TWIGGY_URL/mcp" --transport http \
  --method tools/list --header "Authorization: Bearer $TWIGGY_TOKEN"
```

`bash tests/hidden/inspector.sh` lists the tools and completes an order against a local server on port 3001, once with the `initialize` handshake and once without. [Recorded output](tests/hidden/evidence/inspector.txt) · [Inspector documentation](https://modelcontextprotocol.io/docs/2026-07-28/tools/inspector)

## Run it locally

You need Node.js 22 or later. The first build loads packages from npm and three fonts from Google. No key and no database are needed: the app runs on PGlite in memory and forgets everything when it stops.

```sh
npm ci
npm run build
PORT=3001 npm run start -- --hostname 127.0.0.1
```

Open http://127.0.0.1:3001. Without a model key you can browse, order by hand, open a group and use MCP. For Genie's chat set `GEMINI_API_KEY` (free) or `AICREDITS_API_KEY` (Haiku). With both, Gemini steps in when Haiku fails. A hosted copy also needs `DATABASE_URL`, `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`, and `npm run db:setup` once, and again after each new migration, before the new code goes live. The mail for a forgotten password needs `MAIL_USER` and `MAIL_APP_PASSWORD` of a Gmail account. Without them the page to ask for one, `/forgot`, does not exist (404). `/reset` opens, but the server accepts no new password there. The names are in [.env.example](.env.example).

### If something does not start

| What you see | Reason | What helps |
| --- | --- | --- |
| The build stops with `Failed to fetch ... from Google Fonts` | The build loads three fonts and could not reach `fonts.googleapis.com` or `fonts.gstatic.com` | Check the network or the proxy and run `npm run build` again. After that the fonts lie in the build, and the start needs no network |
| `EADDRINUSE: address already in use` | Another program uses the port | Take another one: `PORT=3005 npm run start -- --hostname 127.0.0.1`, and use it in `BASE_URL` and `UI_URL` too |
| `Could not find a production build` | `npm run build` did not run, or stopped | Run it and read its last lines |
| Genie answers "Genie cannot answer right now" | No model key, or the service behind it refuses the call | Set `GEMINI_API_KEY` or `AICREDITS_API_KEY` and start again. All the rest works without one |
| `BETTER_AUTH_SECRET is not set` or `DATABASE_URL is not set` | Only a hosted copy and `npm run db:setup` need them. `npm run start` works without | Set the names from [.env.example](.env.example) |
| "Forgot your password?" is not there | `MAIL_USER` or `MAIL_APP_PASSWORD` is missing | Set both, or do without |

A request that breaks a rule is refused with a code, such as `OVER_LIMIT` or `CART_CHANGED`. [All codes, when they come and their HTTP status](docs/api.md#refusal-codes)

### Three accounts on your own server

The same three as in [Test logins](#test-logins), with a password that you choose. PGlite forgets them when the server stops.

```sh
DEMO_URL=http://127.0.0.1:3001 DEMO_PASSWORD='<at least 8 characters>' npm run demo:accounts
```

## Tests

```sh
npm run lint
npm run typecheck
npm test -- --maxWorkers=4
BASE_URL=http://127.0.0.1:3001 npm run blackbox -- --maxWorkers=1   # ten minutes, it waits for a real expiry
npx playwright install chromium
UI_URL=http://127.0.0.1:3001 npm run test:ui -- --workers=4
UI_URL=http://127.0.0.1:3001 npx playwright test -c tests/site/playwright.config.ts
TWIGGY_DB=pglite NODE_OPTIONS=--import=tsx UI_URL=http://127.0.0.1:3001 npx playwright test -c tests/voice/playwright.config.ts
```

All but the first three need the built app on port 3001. `BLACKBOX_QUICK=1` leaves the expiry out. The tests for a forgotten password want the page `/forgot`, so start that server with two mail settings. Any words will do, because no mail is sent:

```sh
MAIL_USER=x MAIL_APP_PASSWORD=x PORT=3001 npm run start -- --hostname 127.0.0.1
```

Codex wrote [27 more tests](tests/hidden/README.md) that know only the brief and the HTTP address.

## How AI was used

The owner planned the app, took the decisions and wrote the prompts together with Claude Chat. Three agents built from those prompts, each on its own branch. Claude Code built the server, Genie and the voice, and merged the rest. Codex built search, the HTTP tests and the evals, and reviewed what Claude Code wrote. Antigravity built the first pages, the group pages and the site. [Who did what, how it was checked and what went wrong](docs/ai-usage.md)

The owner's own answers:

**Where did AI help you most in this project?**
AI helped accelerate development, debugging and testing. I assigned responsibilities to different AI agents, defined their tasks and used independent cross-reviews to reduce errors rather than relying on a single AI's judgment.

**Where did you check the AI's work yourself, and what did you find?**
I personally tested the voice assistant and executed black-box tests against the live application. All seven voice scenarios and 52 black-box tests passed. I also identified shortcomings in the frontend design and usability through direct observation.

(Note: 52 was the size of the black-box suite on 23 December, when he ran it. It has grown since.)

**Which decision did you make against what the AI proposed, and why?**
I rejected the AI's generic frontend design and provided my own curated references to establish a distinct product identity. On the backend, I insisted that dietary restrictions persist throughout the ordering process and that unrecognised safety-related inputs be rejected rather than ignored. My priority was to build a reliable, production-oriented application, not just a functional AI demonstration.

**Which part did you not leave to AI?**
I retained control over product strategy, feature prioritisation, design direction and deployment approvals. AI assisted with implementation, but the decisions about what to build, why to build it and whether it met my expectations remained mine.

**What broke that you remember best? How did you notice it, and how was it fixed?**
During evaluations, Genie added an alternative dish without the user's consent. Improving the prompt initially worked, but the issue resurfaced with another model. We replaced prompt-dependent behaviour with deterministic code-level enforcement, making user approval mandatory regardless of the AI model used.

The last answer is intent 33: [the whole story with dates and commits](ARCHITECTURE.md#an-eval-failure).

## Known limits

- The data labels seven allergens: dairy, gluten, soy, peanut, tree nut, egg and shellfish. It says nothing about traces, stock, delivery fees or tax. The bill names what is not known and never calls a dish safe.
- Arrival times use the straight line between two points. Without coordinates in your address they are measured to the middle of the city.
- The server cannot see your yes to an outside assistant. [Why, and what it checks instead](ARCHITECTURE.md#who-can-approve)
- `npm audit` lists four moderate advisories. They are one fault in the development server of an old esbuild below `drizzle-kit`, a tool that writes migrations. The built app does not contain it.
- [What is missing before real customers](docs/startup-gaps.md)
- [Eleven real problems of food apps, what we built for each and what it cannot do](docs/problems.md)

## Licence and credits

The code is public so that it can be read, reviewed and run for evaluation. It is not open source: any other use needs written permission. [LICENSE](LICENSE)

Restaurants, dishes and sample intents belong to AccioJob, who gave them out for India AI Open. The fonts are [Archivo](https://fonts.google.com/specimen/Archivo), [Noto Sans Devanagari](https://fonts.google.com/noto/specimen/Noto+Sans+Devanagari) and [Noto Sans Telugu](https://fonts.google.com/noto/specimen/Noto+Sans+Telugu), all under the SIL Open Font License 1.1. The map comes from [OpenFreeMap](https://openfreemap.org), © [OpenMapTiles](https://www.openmaptiles.org/), data from [OpenStreetMap](https://www.openstreetmap.org/copyright). The packages in the app keep their own licences, mostly MIT and Apache-2.0: [the full list with the texts](docs/third-party-licences.md), made by `npm run licences`.
