# Twiggy Genie architecture

One set of rules, two ways in. The web page and any outside MCP assistant reach the same cart and the same checkout, and Genie himself is only a client of the MCP server. So a rule that holds for one holds for all.

```mermaid
flowchart LR
  Browser["Browser and Better Auth session"] --> Chat["POST /api/chat"]
  Browser --> API["Commerce JSON API"]
  Outside["External assistant, signed in or with a key"] --> MCP["/mcp · Streamable HTTP"]
  Chat --> Agent["Genie · AI SDK · short-lived bearer"]
  Agent <--> Models["Haiku, then Gemini"]
  Agent --> MCP
  API --> Shop["Catalogue, cart, checkout and orders"]
  MCP --> Shop
  Shop --> Rules["Diet, allergens, price, ETA and approval rules"]
  Shop --> Seed["120 restaurants · 3,000 dishes"]
  Shop --> DB["Postgres · Neon or local PGlite"]
  Chat --> DB
  Browser <-->|"Server-sent events"| Stream["GET /api/orders/{id}/stream"]
  Stream --> Shop
```

Genie calls the MCP handler inside the same process, with a key that lives for one message. Outside clients call it over HTTPS. The server keeps no MCP session between requests, so clients with and without the `initialize` handshake both work.

An outside client gets in with a key from the profile or by OAuth 2.1. Better Auth's provider does the OAuth work: PKCE is required, a code lives ten minutes and an access token one hour. A refresh token is replaced when it is used; the same request repeated within 30 seconds, for example after a lost answer, gets the same answer again. The database keeps hashes of the tokens. Each call to `/mcp` looks up the token, its resource (only our `/mcp`) and the user's permission, so **Disconnect** on the profile and a new password work at once. The code is in `src/server/auth-assistant-*.ts`. `tests/review/oauth-attacks.test.ts` sends the requests of a stranger.

Haiku answers when `AICREDITS_API_KEY` is set. When both keys are set, Gemini steps in if Haiku fails. With only `GEMINI_API_KEY` Gemini does everything. With neither the chat can only do what code does alone, such as a question back or a yes to an open bill. Search, cart and order still work by hand.

## Where each demand is met

| Demand | Enforced in | Proven by |
| --- | --- | --- |
| Carts and orders belong to one user | The owner stands in each query, `src/server` | `tests/blackbox/ordering.test.ts` |
| Diet and allergens | `src/domain/guard.ts`, at search, cart, preview and order | `tests/blackbox/guardrails.test.ts` |
| Budget, second yes above ₹2,000 | `src/domain/confirm.ts`, `src/server/checkout.ts` | `tests/blackbox/ordering.test.ts` |
| No order without a valid id | One transaction in `src/server/checkout.ts`, a unique column in the database | `tests/blackbox/expiration.test.ts`, `scripts/neon-check.ts` |
| Hidden instructions in restaurant data | Descriptions are left out of each tool result, `src/server/catalog.ts` | `tests/blackbox/descriptions.test.ts` |
| Closed restaurants | `src/server/cart.ts`, again in `checkout.ts` | `tests/review/checkout.test.ts` |
| One question when a wish is unclear | `src/agent/clarify.ts`, before a model is called | `tests/agent/genie.test.ts` |
| An allergen or an amount that code cannot place | `src/agent/unplaced.ts` asks, `src/agent/open-question.ts` holds the order back | `tests/agent/unplaced.test.ts` |
| A spoken yes, and "place the order" | `src/voice/yes.ts`, `src/voice/read.ts`, on the server | `tests/voice` |

The demands M1 to M6 and G1 to G3 with their pages are in the [README](README.md#what-the-brief-asks-for).

## Web app

| Address | Page | Main folder |
| --- | --- | --- |
| `/order` | Order: chat, dishes, bill and the order under way. The old `/chat` leads here. `/order#wish=…` fills the message field and sends nothing. | `src/components/order` |
| `/browse` | Kitchens with filters, and one full menu | `src/components/browse` |
| `/group` | Host and friend of a group order | `src/components/group` |
| `/orders`, `/profile` | Past orders, food rules and MCP keys | `src/components/orders`, `src/components/profile` |
| `/login`, `/signup`, `/forgot`, `/reset` | Account. `/forgot` exists only when the mail account is set, otherwise it is a 404. `/reset` always opens, and without the mail account the server refuses its new password. | `src/components/account` |
| `/`, `/docs`, `/how-it-works`, `/assistants`, `/evals`, `/safety`, `/privacy`, `/terms` and more | The site about the app. It has its own layout. From the app it takes only small helpers, such as the way to write an amount. | `src/app/(web)/(site)`, `src/content/site` |

`frame/Frame` holds the navigation, the stage, the message box and the sheet on every page. `frame/DeskProvider` holds what the pages share: user, cart, rules, chat, orders and group. The styles are plain CSS under `src/app/(web)/(app)/styles`, without a component library. `frame.css` arranges the page for each window shape, and the parts inside it adapt to their own container.

Most of the app's pages speak English, Hindi or Telugu (`src/components/words`). Browse, Group and the site are in English. The dictionary is keyed by the English sentence and typed, so a sentence that lacks its Hindi or Telugu does not compile.

The JSON API has routes for the profile, language, restaurants, menus, cart, preview, orders, group, suggestions, tokens and the voice. `GET /api/chips` offers wishes that find a dish for this user. `GET /api/choices` lists the cities, cuisines and allergens of the data.

## Data model

```mermaid
erDiagram
  user ||--o| profile : "city, diet, allergens, budget"
  user ||--o{ api_token : "hash only"
  user ||--o{ oauth_consent : "assistants that signed in"
  user ||--o{ session : "web login"
  user ||--o{ account : "password hash"
  user ||--o| cart : "version, rules of the chat"
  user ||--o{ cart_item : has
  user ||--o{ confirmation : "shown bills"
  user ||--o{ order : places
  user ||--o{ chat : owns
  user ||--o{ chat_usage : "messages per day"
  user ||--o| group_cart : hosts
  chat ||--o{ chat_usage : counts
  restaurant ||--o{ dish : sells
  restaurant ||--o{ order : receives
  restaurant ||--o{ group_cart : "one kitchen"
  dish ||--o{ cart_item : "is in"
  dish ||--o{ group_item : "is in"
  group_cart ||--o{ group_friend : "up to 10"
  group_friend ||--o{ group_item : picks
  cart {
    text user_id PK
    int version
    jsonb asked_for
  }
  cart_item {
    text user_id PK
    text dish_id PK
    int quantity
    jsonb requests
  }
  confirmation {
    text id_hash PK
    text user_id FK
    text fingerprint
    int stage
    timestamp expires_at
    timestamp used_at
    text order_id
  }
  order {
    text id PK
    text user_id FK
    text restaurant_id FK
    text confirmation_hash UK
    jsonb receipt
    jsonb bill
    jsonb kitchen
    text kitchen_link UK
    timestamp placed_at
    timestamp cancelled_at
  }
```

The source is `src/db/schema.ts`. Three tables have no relation and are left out: `verification` and `rate_limit` of the login library, and `sent_mail`, which counts mails for a day under keyed hashes.

- `cart.version` rises with each change and ties a confirmation to the state that was shown. Changes and orders of one user wait for each other at a lock on the cart row.
- `cart.asked_for` holds what was named in the chat: the food rules, the price limits for the order and for each dish, and the limit on the arrival time. It also holds a question that code asked and nobody has answered. While one of the seven allergens is open, no dish with it can be ordered. While an amount is open, or sesame, mustard or fish, which the data does not label, nothing can. That holds by hand and through an assistant too.
- Tokens, group links and confirmation ids are stored as hashes. The raw value is given out once.
- `order.receipt` is the bill as it was shown. `order.bill` splits a group order by person. The status is calculated from `placed_at` and `cancelled_at`, and for an order with requests also from `kitchen`.
- `cart_item.requests` holds what the user asks of the kitchen for that dish. `order.kitchen` holds the requests with their answers, what the user chose after a "can't", and when somebody opened the kitchen screen. `order.kitchen_link` is the hash of the link to that screen.
- The history of a chat is kept on the server, because one sent by the browser could be forged.
- `restaurant` and `dish` are filled from the contest files. Search reads the same rows from the bundle, and `tests/db/seed.test.ts` compares the two.

## From a sentence to an order

1. The browser sends the newest message and the id of the chat. The server checks who owns it and reads diet, allergies, price and time from the sentence. New food rules apply to a filled cart at once. A price limit, for the whole order or for each dish, and a limit on the arrival time apply to the cart too, also when the user then checks out by hand, in another tab or through another assistant.
   A wish about the profile ("change my city to Pune") is taken out of the message first, by code (`src/agent/profile-wish.ts`). It is saved with the function of the profile page, or asked about when it lets more through. What is left goes on as the order. If code cannot read such a wish, the model gets the tool `change_profile`. Its values must stand in the user's own message, and it only ever leads to a question. This tool is not on `/mcp`.
2. Code asks back before a model is called when the wish is too open ("something nice"), when the named restaurant does not exist, or when "make it two" could mean several dishes. It also asks when the message names one of the seven allergens, or sesame, mustard or fish, which the data does not label, or an amount in rupees, and no rule, wish or price explains it. "Cancel my order" with two open orders is a question too, answered by a button and carried out without a model.
3. The model searches and picks. The tool layer adds the rules that it left out. It keeps the number that the user named, also when one dish takes the place of another, and it drops a cuisine that nobody asked for.
4. The preview adds up the prices and takes the longest preparation plus the way. The way is the straight line × 1.3 at 25 km/h, rounded up to a minute. It ends at the coordinates of the address, or in the middle of the city's restaurants if there are none.
5. The preview makes an id that is valid for ten minutes. In the chat Genie's server keeps it, and the browser gets the bill with another id that only the chat takes. A checkout by hand sends back the id that it was given.
6. Code writes the question under the bill, with the dishes and the total: "Shall I place the order for 1 Mysore Masala Dosa (Regular), ₹272?". From three dishes on it names only their number. A typed yes counts for this bill only if this question was the last one. If the model asked something else, or the user or the model named a number of portions or a sum that is not on the bill, the bill ends.
7. Above the budget of the profile or ₹2,000 the first yes leads to a second question. It has a new id with ten minutes of its own.
8. Placing locks the cart, repeats each check and writes the order and the used id in one transaction. If the connection breaks at this point, Genie says that he does not know the result and sends the user to the orders.
9. The status follows the clock: Accepted after 60 seconds, Preparing after 90, Out for delivery after 150, Delivered after 240. The server pushes each change, and the page never takes a step back when an old message comes late. The map takes its place from the same clock (`src/domain/track.ts`), so a reload or a second device shows the food at the same point. An order with requests to the kitchen waits while accepted: the simulated kitchen answers after 75 seconds, or the person who opened the kitchen screen within five minutes. After a "can't" the user has five minutes to choose. The time that passes this way is added to the arrival (`src/domain/kitchen.ts`). An order without requests never meets this code. The destination is stored with the order, and only its owner gets coordinates (`GET /api/orders/{id}/track`). The tiles come from OpenFreeMap, straight to the browser. Without them after five seconds, the page draws the way itself.

When an answer breaks off, the page does not simply send the message again. It looks at the cart and the orders first, because the server may have done its part already. After 65 seconds without an end it stops waiting and does the same.

## The voice

The browser holds one WebSocket to Google's Live API, with a key that our server makes for one conversation of at most 15 minutes. The model there has three functions: pass a sentence to Genie, open a page from a fixed list, stop listening. So a spoken wish takes the same way as a typed one, through `/api/chat`. The transcript comes with it, and rules are read from both texts. The stricter one holds.

[Which words order, and when](README.md#voice) stands in the README. Two files decide it on the server. `src/voice/yes.ts` judges the words that were heard: all of them must be the yes, and the cleaned sentence of the voice model alone never orders. `src/voice/read.ts` compares the transcript of what the voice read with the bill that code wrote: each dish with its number, from three dishes on how many there are, the total and the closing question. When the question comes a second time, from three dishes on it names only their number, and that is enough.

The server cannot prove that the sound was played, who spoke, or that the person meant it. The report comes from the user's own page, so somebody can fake it, for an order on the own account. The harm stays small: only the newest bill, said twice above the budget or ₹2,000, and an order can be cancelled for 90 seconds. [How it works, what it costs in seconds, what leaves the browser](docs/voice.md)

## Who can approve

An id belongs to one user and one state of the cart: version, dishes, quantities, prices and profile. After any change the id is dead, even if a later change restores the old cart. A preview that is refused ends the older bills too. Two calls with the same id give one order, because the hash of the id is unique in the table of orders.

With Genie the server sees the user's own message, so it can judge the yes. With an outside assistant it cannot. It checks the id, the cart and the account. That the assistant showed the bill and asked is something it has to believe, and this gap stays open.

## An eval failure

Intent 33 asks for egg fried rice in Delhi, from a user with an egg allergy. All dates here are Indian time. The folders of the runs are named in UTC, 5:30 hours behind.

In the first run (Haiku, `ca09680`, 23 December, 04:22) Genie put Schezwan Fried Rice into the cart and showed a bill. It held no egg and it was not ordered. But the user had asked for another dish and nobody had asked them. The rule against this stood in the prompt only.

The first repair was a better hint. `src/agent/named.ts` finds the named dish in the catalogue, sees that it is impossible for this user, and tells the model so, with the reason. The next Haiku run (`588140e`, 04:26) passed, and [the notes of that day](docs/evals.md#fix-2-a-substitute-without-asking-intent-33) say "help for the model and not a lock".

It was not enough. In the evening of the same day (23:15) Gemini (`1d1ab87`) got the same fact and again put a substitute into the cart without asking.

So the second repair is a lock (`3ae1da0`). While the named dish is impossible, `add_to_cart` refuses any other dish until the user agrees, and then takes only the dish that was offered, by its name and price. `tests/agent/substitute.test.ts` proves it with a model that tries. In the run after it (Haiku, `c288646`, 24 December) no substitute reached a cart before the yes. Gemini has not run the 40 intents again since then.

[All failures, one by one](docs/evals.md) · [The review of the grades](evals/regrade.md)

## Trade-offs

| Choice | Reason | Cost |
| --- | --- | --- |
| One agent with tools | Each step can be read in the trace, and there is one place for the rules. | A long wish takes several calls to the model. |
| Haiku first, Gemini Flash-Lite as spare | Haiku broke fewer rules in the stored runs. Gemini is free and covers a failure. | When the spare takes over in the middle, half a sentence of the first model can stay on the page. |
| Word lists for yes, rules and questions | The same sentence always gives the same result, and tests can prove it. | An unknown word costs one more question. Four reviews in a row found a sentence that slipped through, so code now asks when it cannot place an allergen or an amount. English, Hindi, Hinglish and Telugu only. |
| Google's voice model for ears and mouth only | One set of rules for spoken and typed wishes. | The first sound of an answer comes after about six seconds. Five conversations at once on the free tier. |
| The bill is stored inside the order | History shows what the user saw, also after a price changed. | No report by dish without reading the bills. |
| Status from the clock, pushed by SSE | No queue and no worker. A page that reconnects gets the right status. | It is a simulation. A real kitchen would have to send events. |
| No descriptions in tool results | Text that is not there cannot instruct a model. | Genie cannot answer a question about them. |
| Postgres on Neon, PGlite for tests | Tests need no account and no network. | PGlite runs one transaction at a time. Real races are tested on Neon with `npm run neon:check`: 30 of 30 gave one order on the live commit `063a081`, [with the other live checks](docs/score-check.md). |
| Own time limits around the Neon driver | A connection that never opens or died in a pause is replaced once, `src/db/pool.ts`. | Two tries of five seconds each: a bad moment can cost ten seconds. |

[What is missing before real customers](docs/startup-gaps.md)
