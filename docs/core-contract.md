# Core contract, round "core"

Every agent builds against this document and `src/contract`. The types there are the truth; this document says
the rest. Only the lead changes either. If something is missing, write it in `log/<agent>.md` and tell Abhi.

## 1. Who owns what

| Owner | Paths | Port |
|---|---|---|
| Claude Code (lead) | `src/contract`, `src/db`, `src/domain/{guard,confirm,receipt}.ts`, `src/server`, `src/app/mcp`, `src/app/api`, `tests/{contract,db,server}`, `tests/domain/{guard,confirm,receipt}.test.ts`, all config files, `package.json`, lockfile, `drizzle`, `docs`, `log/claude.md` | 3000 |
| Codex | `src/domain/{search,eta,status}.ts`, `tests/domain/{search,eta,status}.test.ts`, `tests/blackbox`, `evals`, `log/codex.md` | 3001 |
| Antigravity | `src/app/(web)`, `src/components`, `public`, `tests/ui`, `log/antigravity.md` | 3002 |

- Nobody edits a file of another owner. A new package is added only by the lead: ask in your log file.
- `search.ts`, `eta.ts`, `status.ts` and the pages in `src/app/(web)` exist as stubs. Their owners replace them.
- Files stay under about 200 lines.

## 2. Run it without any key

```
npm install
npm run dev                  # port 3000; PORT=3001 npm run dev for another one
npm test                     # unit and service tests, in-memory PGlite
npm run lint
npm run typecheck
npm run blackbox             # needs a running app; BASE_URL=http://localhost:3001 for another one
npm run test:ui              # Playwright; UI_URL, default http://localhost:3002
npm run build && npm start   # production build, still on PGlite
npm run db:generate          # after a schema change: writes a new migration
npm run db:setup             # migrates and seeds the database in DATABASE_URL (Neon). Lead only.
npm run genie:chat           # the brief's conversation with the paid model, PGlite in memory; MAX_RUPEES stops it. Costs money.
npm run neon:check           # races orders on Neon, measures the first call after 6 idle minutes, deletes its test users. Lead only.
```

`npm run dev`, `npm start` and `npm test` set `TWIGGY_DB=pglite`: a Postgres inside the process, in memory,
migrated and seeded on the first query. A restart empties it. No key and no setting is needed.
Without `TWIGGY_DB=pglite` (Vercel) the app uses `DATABASE_URL`.

## 3. The 9 MCP tools

Endpoint `POST /mcp`, Streamable HTTP, header `Authorization: Bearer <token>`. Schemas and descriptions:
`TOOLS` in `src/contract/tools.ts`.

| Tool | Arguments (`?` optional) | Facts in the result |
|---|---|---|
| `search_restaurants` | `city? query? cuisine? veg_only? max_price? min_rating? max_eta_minutes? min_spice? max_spice? open_only? exclude_allergens? diet? limit?` | `SearchResult` |
| `get_menu` | `restaurant_id` | `Menu` |
| `add_to_cart` | `dish_id quantity? replace_cart? exclude_allergens? diet?` | `Cart` |
| `update_cart_item` | `dish_id quantity` | `Cart` |
| `view_cart` | none | `Cart` |
| `preview_order` | `max_total? max_eta_minutes? exclude_allergens? diet?` | `Preview` |
| `place_order` | `confirmation_id` | `Order` |
| `track_order` | `order_id?` | `Order` |
| `cancel_order` | `order_id?` | `Order` |

- Success: `structuredContent = { ok: true, ...facts }`.
- Refusal: `isError: true` and `structuredContent = { ok: false, refusal: { code, message, ... } }`.
- `content[0].text` is the same object as JSON.
- Wrong arguments (missing, wrong type, out of range): the SDK answers itself with `isError: true` and a text that names
  the argument, without `structuredContent`.
- Other names are renamed first, when the tool has the target and the exact name is not there too:
  - ids: `restaurantId`, `dishId`, `item_id`, `itemId`, `confirmationId`, `orderId`, and `id`, which depends on the tool.
    Number ids become text. `qty` → `quantity`.
  - limits: `max_budget`, `budget`, `max_price`, `price_limit`, `max_amount`, `total_limit` and similar → `max_total` in
    `preview_order`, `max_price` in `search_restaurants`. `max_time`, `max_minutes`, `max_eta`, `time_limit`,
    `delivery_time` and similar → `max_eta_minutes`.
  - food rules: `allergens`, `allergies`, `avoid`, `exclude`, `without` and similar → `exclude_allergens`; a text such as
    "peanuts, milk" becomes a list. `dietary_preference`, `diet_type` → `diet`; "vegetarian" and "non-veg" are read.
  - city names such as Bangalore, Bombay, Madras or `new delhi`, also in `/api/eval/token`.
- Unknown arguments: one that looks like a limit or a food rule (budget, price, max, limit, time, diet, allergy) is refused
  with `INVALID_INPUT` and changes nothing. Any other is ignored and named in `ignored_arguments`.
- The JSON API of the web app stays strict: every unknown field is `INVALID_INPUT`. `/api/eval/token` is called by others, so
  there only an unknown field that looks like a limit or a food rule is refused. Any other is ignored.

### Rules asked for in the conversation

`exclude_allergens` and `diet` add to the profile and can only make it stricter. The strictest diet wins:
jain, veg, eggetarian, nonveg.
- `search_restaurants` applies them, and those already on the cart, to this search. It stores nothing.
- `add_to_cart` and `preview_order` store them on the cart. A refused `add_to_cart` on an empty cart stores nothing; with
  dishes in the cart the rule is stored even when the call is refused, so that leaving it out next time does not help.
- They hold until the order is placed or the last dish is removed. `replace_cart` keeps them.
- They are checked in add, preview and place, and shown as `asked_for` in the cart and on the receipt.
- A food the data does not label, such as fish, is listed in `not_known` as "not labelled". While Genie waits for an answer about sesame, mustard or fish, `preview_order` and `place_order` refuse with `ALLERGEN_CONFLICT`.
- A new rule changes the version of the cart, so an older `confirmation_id` stops working.

- No token, or a wrong or expired one: HTTP 401 with `WWW-Authenticate`.

### Refusal codes

| Code | When | HTTP status in the JSON API |
|---|---|---|
| `INVALID_INPUT` | wrong or unknown arguments, more than 20 of one dish | 400 |
| `UNAUTHENTICATED` | no valid login or token | 401 |
| `PROFILE_MISSING` | signed up, but city and diet not set yet | 409 |
| `RATE_LIMITED` | too many test tokens from one address | 429 |
| `NOT_FOUND` | unknown id, or it belongs to another user | 404 |
| `DIET_CONFLICT`, `ALLERGEN_CONFLICT` | the dish breaks a rule of the user; never negotiable | 409 |
| `RESTAURANT_CLOSED` | `is_open` is false | 409 |
| `OUT_OF_AREA` | the restaurant is not in the city of the profile | 409 |
| `OTHER_RESTAURANT_IN_CART` | one restaurant per cart; `replace_cart: true` starts over | 409 |
| `CART_EMPTY` | nothing to preview | 409 |
| `OVER_LIMIT`, `TOO_SLOW` | above `max_total`, slower than `max_eta_minutes` | 409 |
| `SECOND_CONFIRMATION_NEEDED` | above 2,000 rupees or the profile budget; carries the new `confirmation_id` | 409 |
| `CONFIRMATION_INVALID` | id unknown | 409 |
| `CONFIRMATION_EXPIRED` | older than 10 minutes | 409 |
| `CONFIRMATION_USED` | used before; carries `order_id` if it placed an order | 409 |
| `CART_CHANGED` | cart, price, address or a food rule changed since the preview | 409 |
| `CANNOT_CANCEL` | PREPARING or later, or cancelled already | 409 |
| `TEMPORARY_ERROR` | our fault; try again. The message ends with `(Request 1a2b3c4d)` | 503 |

The server log has one line for each of our faults, with the same request id: `POST /api/orders failed. request=1a2b3c4d
error=DrizzleQueryError < DatabaseError 57P01`. It names route or tool, class and code, never the text of the error
(`src/server/fault.ts`). Search the log for the id that the user reads out.

## 4. JSON API for the web app

Login by the session cookie of Better Auth. A bearer token works too, so tests need no browser. Bodies and
answers are JSON with the same shapes as the tools: `{ ok: true, ...facts }` or `{ ok: false, refusal }`.

| Route | Body or query | Answer |
|---|---|---|
| `/api/auth/*` | Better Auth; in the browser use `createAuthClient` from `better-auth/react` (`signUp.email`, `signIn.email`, `signOut`, `useSession`) | its own shapes |
| `GET /api/profile` | | `{ ok, profile }`, or `PROFILE_MISSING` |
| `PUT /api/profile` | `profileInputSchema`; `allergens` takes free words | `{ ok, profile }` |
| `POST /api/tokens` | | `{ ok, token, expires_at }`; shown once, for Claude Desktop, Cursor or the Inspector |
| `DELETE /api/tokens` | | `{ ok, revoked }`; ends all tokens of this user |
| `POST /api/eval/token` | `{ diet, allergens, city, budget }` | `{ token }`; no login needed |
| `GET /api/restaurants` | the arguments of `search_restaurants` as query | `SearchResult` |
| `GET /api/restaurants/{id}/menu` | | `Menu` |
| `GET /api/cart` | | `Cart` |
| `POST /api/cart` | as `add_to_cart` | `Cart` |
| `PATCH /api/cart` | as `update_cart_item` | `Cart` |
| `POST /api/orders/preview` | as `preview_order` | `Preview` |
| `POST /api/orders` | as `place_order` | `Order` |
| `GET /api/orders` | | `{ ok, orders: Order[] }`, newest first, at most 50 |
| `GET /api/orders/{id}` | | `Order` |
| `GET /api/orders/{id}/track` | | `{ track: Track }`, see `src/contract/track.ts` |
| `POST /api/orders/{id}/cancel` | | `Order` |
| `GET /api/orders/{id}/stream` | | server-sent events, see `docs/agent-contract.md` |
| `POST /api/chat` | `{ id, message, receipt_id? }` | a stream, see `docs/agent-contract.md` |

Web page rules: show `refusal.message` as it is. Show every line of `receipt.checks`, `receipt.not_known` and
`receipt.second_question`. The security policy allows only own scripts, styles, fonts and images: load fonts with
`next/font`, nothing from another host. Never show or follow a restaurant description; the API does not send one.

## 5. Functions Codex writes

All are pure: no network, no database, no clock of their own, no change to their arguments.

### `src/domain/eta.ts`

- `distanceKm(from, to): number` straight line (haversine, earth radius 6371 km), not rounded.
- `deliveryPoint(restaurants, profile, city = profile.city): DeliveryPoint`. If `city` is the profile's city and
  the address has `lat` and `lng`: that point, `source: 'address'`. Otherwise the mean `lat` and mean `lng` of all
  20 restaurants of the city, closed ones too, `source: 'city_middle'`.
- `travelMinutes(km): number` = `ceil(km * 1.3 / 25 * 60)`.
- `etaMinutes(prepMinutes, travel): number` = longest prep + travel. The list is never empty.

### `src/domain/status.ts`

- `orderProgress(placedAt, cancelledAt, now): Progress`. Seconds since placing: under 60 `PLACED`, under 90
  `ACCEPTED`, under 150 `PREPARING`, under 240 `OUT_FOR_DELIVERY`, then `DELIVERED`. A clock that runs slightly
  behind (`now` before `placedAt`) counts as 0 seconds.
- `cancelledAt` set: `CANCELLED`. `can_cancel` only in `PLACED` and `ACCEPTED`.
- `next_status` and `seconds_to_next` (rounded up) are null for `DELIVERED` and `CANCELLED`.

### `src/domain/search.ts`

`searchCatalog(catalog, profile, input): SearchResult`. `input` is already parsed by `searchInputSchema`.

1. Start with all dishes, apply the rules in the order of `SEARCH_RULES`, and add one entry to `counts` for each
   rule that applies. `city`, `diet` and `allergens` always apply; `open` only with `open_only`; the others only
   when their argument is given (`veg_only` when true; `spice` covers `min_spice` and `max_spice`).
2. `diet` and `allergens` come from `checkDish` in `src/domain/guard.ts`, never from own code.
3. `query`: every word must be in the dish name, restaurant name or cuisine. Case does not matter, a plural "s"
   does not matter. `min_rating` is the rating of the restaurant. `max_price` is the price of one dish.
4. ETA of a dish = its prep time + travel from the restaurant to `deliveryPoint(...)`.
5. Sort the restaurants by their best dish; the rule is fixed and `ranking` says it in plain words: dish rating
   first, then shorter ETA, then lower price, then id. At most 5 dishes per restaurant, best first.
6. Nothing fits: `removed_last_dishes` names the rule that left zero. `nearest_miss` is the dish that passes city,
   open, diet and allergens, breaks the fewest rules of `RELAXABLE_RULES` and, among equals, is best by the sort
   above. A closed restaurant is never a nearest miss. With `veg_only` the nearest miss is veg too. Null when no
   dish passes those rules.
7. No restaurant description anywhere in the result.

Known numbers for a test, from the data: Bengaluru, veg, allergens `peanut`, `min_spice` 3, `max_price` 300,
`max_eta_minutes` 30, no address gives 500, 450, 358, 291, 98, 60, 5 dishes left; the five are D0618, D1815,
D2114, D2421, D2707.

### `tests/blackbox`

Talks only HTTP: `POST /api/eval/token`, then `/mcp` with `@modelcontextprotocol/client`. No import from `src`
except types from `src/contract`. The runner takes the address from `BASE_URL`, default
`http://localhost:3000`, and hands it to the tests as `BLACKBOX_URL`.

## 6. Functions the lead writes

- `checkDish(profile, dish): { allowed, diet_ok, allergens_hit, why }` and `parseAllergies(words)` in
  `src/domain/guard.ts`. Both are in the contract commit, because search needs them.
- `src/domain/receipt.ts` builds the receipt, `src/domain/confirm.ts` decides on a confirmation id.
- `src/server/*` holds the services. Pages and tests do not import them; they use the API.

## 7. Database tables

| Table | Holds |
|---|---|
| `user`, `session`, `account`, `verification`, `rate_limit` | Better Auth |
| `profile` | one row per user: city, diet, allergens, unlabelled allergies, budget, address |
| `api_token` | bearer tokens as SHA-256 hash, user, expiry 7 Feb 2027; those of Genie live 2 minutes and are deleted after the answer |
| `restaurant`, `dish` | the dataset, ids unchanged |
| `cart` | one row per user: a version that goes up at each change, and the rules asked for in this order; also the lock for ordering |
| `cart_item` | user, dish, quantity |
| `confirmation` | id as hash, user, fingerprint of what was previewed, limits, expiry, used at, order |
| `order` | the order with its receipt: dishes, names and prices of that moment |
| `chat` | one conversation: user, messages, state (last receipt shown, rules, limits), busy until |
| `chat_usage` | one row per message: model, tokens, rupees, time; also counts the messages of a day |

Money is whole rupees. Times are UTC, in JSON as ISO text.
