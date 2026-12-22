# Claude Code, lead: what each file does

For each file: what it does, why this way, what broke, one question an interviewer could ask.

## Contract

**src/contract/catalog.ts, shop.ts, search.ts, refusal.ts, tools.ts**
- Zod schemas for every shape, and the TypeScript types made from them. `TOOLS` in tools.ts holds name, description, input and output of the 9 tools in one place.
- Why: one definition serves the MCP schemas, the API checks and the types, so they cannot drift apart.
- Broke: nothing at run time. A refusal must fit the published output schema as well, because older MCP clients check it (as I remember v1; not tested against a v1 client), so all facts in an output are optional next to `ok` and `refusal`.
- Question: why are inputs strict? A mistyped limit such as `max_prize` would otherwise be dropped in silence, and the user would get a dish above the limit.

## Rules, pure functions

**src/domain/guard.ts**
- `checkDish` decides if a user may have a dish. `parseAllergies` sorts free words into the 7 allergens the data labels and those it does not.
- Why: search, menu, cart, preview and order all call the same function, so a model cannot talk its way around one of them.
- Broke: "peanut butter" first landed in "not labelled". Now each word of a phrase is looked up too.
- Question: what happens with "nuts"? It is unclear, so it blocks peanut and tree nut. Too strict is safe here, too loose is not.

**src/domain/confirm.ts**
- `fingerprint` hashes everything the user saw: cart version, dishes, quantities, prices, profile. `decide` says what a confirmation id may do now: order, ask again, or a refusal.
- Why: the yes belongs to one exact cart. A model that changes the cart after the yes has no yes any more.
- Broke: nothing. The order of the checks matters: "used" comes before "changed", because an order empties the cart.
- Question: why does the confirmation live in code and not in the prompt? A prompt is a request, this is a lock. Text hidden in a menu can change what a model says, but it cannot make a valid id.

**src/domain/receipt.ts**
- Builds the receipt: five checks, each with the data it rests on, what the data cannot tell, and whether a second question will come. `refusalOf` turns the first failed check into a refusal code.
- Why: preview and order build the same receipt, so what is shown and what is enforced are the same thing.
- Broke: nothing.
- Question: why does it never say "safe for a fish allergy"? The data has no label for fish. It says "not labelled" and tells the user to ask the restaurant.

## Database

**src/db/schema.ts, auth-schema.ts**
- Our tables and the ones Better Auth expects. The receipt is stored with the order as it was at that moment.
- Why: a later price change must not rewrite an old order.
- Broke: I first had an `order_item` table. Nothing read it, because the receipt already holds the lines, so I removed it before any lasting database existed.
- Question: what stops two orders from one confirmation if the code has a fault? `confirmation_hash` is unique in the order table, so Postgres itself refuses the second row.

**src/db/client.ts, local.ts, seed.ts, setup.ts**
- client.ts opens Neon over WebSocket, or with `TWIGGY_DB=pglite` a Postgres in memory that local.ts migrates and seeds. setup.ts does the same by hand for Neon.
- Why: tests and all three agents run without a key, on real Postgres SQL. WebSocket and not HTTP, because an order needs a real transaction.
- Broke: PGlite was loaded on the live server too, only to stay unused. It now sits in its own file that loads only when needed.
- Question: how do you know the tables equal the dataset? `tests/db/seed.test.ts` seeds twice and compares every row with the JSON.

## Services

**src/server/auth.ts, tokens.ts, users.ts**
- Better Auth for sign-up and login, bearer tokens for MCP, and the profile. Tokens are random and only their hash is stored.
- Why: whoever reads the database still cannot act as a user.
- Broke: the build failed without a key, because Next.js loads every route while building. The check for a missing secret now lets the build pass and still stops a live server.
- Question: why SHA-256 for tokens and not bcrypt? A token has 192 random bits, so nobody can guess it from the hash. Passwords are guessable; Better Auth hashes them with scrypt.

**src/server/cart.ts**
- Adds, changes and shows the cart. Each change locks the user's cart row and raises its version.
- Why: the version makes every older confirmation useless, also when the cart returns to the same content.
- Broke: nothing. A test covers the case: preview twice, order with the second id, add the same dish again, try the first id. It is refused.
- Question: why refuse a dish already in the cart step and again in the preview? The profile can change in between.

**src/server/checkout.ts**
- `previewOrder` builds the receipt and makes an id. `placeOrder` runs in one transaction under the lock of the cart row.
- Why: a second call at the same moment waits for the lock and then finds the id used.
- Broke: nothing. Open point: PGlite has one connection, so it runs transactions one by one anyway. The real race must be tested on Neon.
- Question: why is the restaurant checked again in place_order? It can close in the 10 minutes after the preview.

**src/server/orders.ts, catalog.ts**
- Track, list and cancel orders; search and menu. The status is worked out from the clock and never stored.
- Why: no background job is needed, which a free serverless plan does not offer anyway. A card names its fields one by one, so a restaurant description cannot slip out.
- Question: how do you stop prompt injection from the menu? The text never leaves the server, and even a fooled model has no way past the guard and the confirmation.

**src/server/mcp.ts, aliases.ts, src/app/mcp/route.ts**
- Registers the 9 tools, checks the bearer token and renames other argument names before the SDK checks them. Every request gets a fresh server bound to one user.
- Why: no session has to be kept, so it works on serverless, and clients with and without the handshake are both served.
- Broke: nothing; both kinds of client are tested with the real SDK client.
- Question: what does a wrong token get? 401 with `WWW-Authenticate`, before any tool code runs.

**src/server/http.ts, src/app/api**
- `userRoute` wraps every route: login first, then the service, then one error shape. The routes only connect a path to a service.
- Why: the web page and the MCP tools go through the same services and the same rules.
- Question: what does a caller see when the database is down? 503 and TEMPORARY_ERROR, the details go only to the server log.

**next.config.ts**
- Security headers for every page, and PGlite kept out of the bundle.
- Broke: security-check failed because no header was set.
- Question: why is `unsafe-inline` allowed for scripts? Static pages cannot carry a nonce. React escapes all text, and the page loads nothing from another host.
