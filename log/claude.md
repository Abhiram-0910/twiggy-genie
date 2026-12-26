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

## Round 2: merges and rules from the conversation

**src/domain/guard.ts (`readAsk`, `mergeAsked`, `addRules`)**
- Sorts what a call asks for, adds it to earlier rules and puts it on top of the profile. The strictest diet wins and the lists of foods are joined.
- Why: search, cart, receipt and confirmation already take a profile. They now get the stricter profile, so no second check exists that could be forgotten.
- Broke: nothing. But when I made the diet loosenable on purpose, no test failed. A test for a jain profile and the wish "veg" was added.
- Question: why can a request not loosen the profile? The words may come from a fooled model. The worst it can do is to block too much.

**src/server/cart.ts, checkout.ts, migration 0001**
- One column on the cart row holds the rules of this order. A new rule raises the version of the cart, so an older confirmation id stops working.
- Why on the cart: it is already locked for every change and every order, and it ends with the order.
- Question: why is the rule stored when the preview is refused? Otherwise the same call without the rule would pass.

**src/server/aliases.ts (`sortArguments`), mcp.ts**
- Splits arguments into known, harmless and rule-like. Rule-like ones are refused, harmless ones are named in the result.
- Why: the SDK gets loose schemas, because a strict one refuses everything and a normal one drops the extras in silence.
- Broke: one old test expected that a second name for the same argument vanishes. It now has to be named as ignored. The value that wins is the same as before.
- Question: what does `budget` in add_to_cart do? It is refused, because that tool has no limit and dropping it would hide a wish.

**vitest.blackbox.config.ts**
- Vitest replaces BASE_URL inside tests. The config reads it before that and hands it on as BLACKBOX_URL.

**Web files of Antigravity that I changed for the guest rule**: GuestStartButton, parse-request, use-order-desk, ProofReceipt, chat page.
- Broke: my first parser read "no peanuts, paneer please" as "no paneer". A test found it.
- UI test "TEMPORARY_ERROR" lived from the search stub. It now gets a 503 through a route in the test; what the page must show is unchanged.

## Findings of /code-review, for the owners of the files

Found by reading. Only the first one was checked by me against the data.

Codex
1. evals/verify.ts:60: `startsWith('chicken biryani')` can never match, the dishes are called "Hyderabadi Chicken Biryani". Intents 8, 22 and 36 fail for every agent.
2. evals/runner.ts:84: `agent.respond` and `createAgent` are not stopped after 60 seconds. One stuck call blocks the whole run.
Solved by the lead: BASE_URL, a query without letters (contract), unlabelled foods in search (`not_known`).

Antigravity
1. use-order-desk: after an order, no second receipt appears without a new search (`placedOrder` stays).
2. profile page: when loading fails, the form shows defaults. Saving then removes the stored allergens.
3. parse-request: "within 30 minutes" is also read as a price of 30.
4. parse-request: "not spicy" sets a minimum spice.
5. chat page: after "Hold on" the old Yes button returns with a used id.
6. use-order-desk: a new limit in a later message does not replace the old one in "Max rupees" and "Max minutes".
7. chat page: changing a limit after the preview leaves the old receipt and Yes button.
8. use-order-desk: a limit of 0 or below is dropped without a message.
9. TokenManager: a guest who revokes all tokens loses the session for good.
10. GuestStartButton: replaces an existing login or guest without asking.
11. parse-request: left-over words such as "two" or "dinner" become required search words.
12. parse-request: "1,200", "less than 300 rupees" are not read as limits.
13. parse-request: "egg fried rice" loses the word egg.
14. profile page: a new city keeps the old map point, so arrival times are wrong.
15. use-order-desk: a failed cart load looks like an empty cart.
16. chat page: the tracker does not refresh.
17. orders page: the reason for a refused cancel disappears at the next refresh.
18. login, signup, sign out: a lost connection leaves the button disabled.
Solved by the lead: allergies in ordinary words, "non-vegetarian", the UI test.

## Round 3: fixes from the Codex review, Neon

**src/server/users.ts (`saveProfile`)**
- Saves the profile and raises the version of the cart in one transaction. The update locks the cart row as an order does.
- Why: the fingerprint alone cannot see a change that was undone.
- Question: why is a version better than comparing the content? The same content can come back, a version cannot.

**src/server/checkout.ts, migration 0002**
- Price and time limit are both stored with the confirmation id and checked again when the order is placed, also after the second question.
- Question: why does a price change give CART_CHANGED and a slower kitchen TOO_SLOW? The price is part of what he said yes to. The time matters only against the limit he named.

**src/db/setup.ts**
- Counts the tables first and stops if the database holds tables of something else. Prints only counts.

**scripts/neon-check.ts**
- Sends two place_order calls at the same moment over two connections, counts the orders in the database, waits, measures the first call and deletes the users it made.
- Why over HTTP: this is the way a real assistant calls, through the app and its pool of connections.
- Control: with the lock taken out, two ids of one cart gave two orders in 10 of 10 rounds. The same id twice gave one order even then, because the unique column stopped the second.
- Question: what does the lock add when the column is unique? Two ids of one cart have different hashes, so only the lock stops them.

## Round "genie": the web agent

**src/agent/clear-yes.ts, bans.ts, limits.ts**
- Read the user's own words: is the whole message a yes, which foods or diet are named, which price or time. English, Hindi, Hinglish, Telugu.
- Why word lists and not a model: the same words always give the same answer, for nothing and in no time, and he can read why.
- Broke: "moongfali nahi" and "palli vaddu" were not read at first. Found by the tests.
- Question: why is "yes, but make it two" no yes? Every word of the message must belong to a known yes. "but" does not.

**src/agent/state.ts**
- What the server remembers of a chat: the last receipt with its confirmation id, the rules and limits named, whether Genie asked last. `tighten` adds them to a tool call; the stricter value wins.
- Broke: a new rule after a receipt left the old receipt open for a yes. Now it drops the receipt.
- Question: why does "make it two" lift the 300 rupees? The limit was named for one dish. Genie names the new total, and a "total budget" stays.

**src/agent/toolbox.ts**
- A real MCP client of our own /mcp. Its fetch hands the request to the handler in the same process. All calls pass one function: rules added, place_order guarded, the page told.
- Why: the brief asks for the same MCP tools, and no public address is needed.
- Question: can the model order alone? No. It never sees a confirmation id, and the code passes one only after a yes to a receipt from an earlier answer.

**src/agent/turn.ts, prompt.ts, answer.ts, store.ts**
- One message in, one answer out. A yes right after a receipt is placed by code without a model. Otherwise the loop runs: 8 steps, 45 seconds, 700 output tokens a step. `store` lets one answer run at a time and counts 60 messages a day.
- Broke 1: Genie forgot its own tool results, because in AI SDK 7 a step reports only its own messages. The test of the stored conversation found it.
- Broke 2: in a real run Haiku listed five dishes and asked "which one?", then asked again after "yes". The prompt now says to pick one, and what a yes to a recommendation means. One later run was right. This is style, not a lock: the evals must count it.
- Question: why does the yes need no model? It has only one meaning there, so a model could only get it wrong, and it costs nothing.

**src/agent/models.ts**
- Haiku through AICredits, Gemini Flash-Lite as spare. The spare takes over before the first word of a step: on an error, on 402, or after 15 seconds. Works out the rupees.
- Broke: the balance fell 10% more than the listed price; the factor is now in the code. The cache switch of the gateway had no effect in two forms and is not used.
- Question: why does Gemini need a mark on the tool calls of Haiku? Gemini 3 refuses calls without its own signature; Google documents this value for calls from another model.

**src/server/order-stream.ts, src/app/api/chat, src/app/api/orders/[id]/stream**
- The status as server-sent events, 280 seconds at most, because the host ends a function at 300. The chat route turns every fault after the start into a part that the page can show, and always frees the chat.

**scripts/genie-chat.ts**
- A real conversation in the terminal, on the database in memory. Reads the balance before and after and before every paid step, and stops at MAX_RUPEES.

## Round "genie": after the Codex review

**src/agent/spare.ts (new, out of models.ts)**
- The stand-in: takes over before the first word, and now also in the middle of a step. After a tool call the step simply ends and the spare does the next one.
- Broke: an error behind the first word ended the answer. The raw text of the provider stood in the log.
- Question: why is a dish added once, when both models add it? The toolbox remembers what this answer added, because the user asked once.

**src/agent/turn.ts, state.ts, toolbox.ts**
- A question of Genie retires the receipt before it. An allergy without a label is asked about by code. Telugu digits are read.
- Question: why not leave the allergy question to the prompt? The review showed a model that skipped it.

## For Codex: faults of the runner and the graders (code review of genie-codex, 23 Dec)

The lead changes no grader. Please fix these in evals, each with a test, before the second run. The first run is made with the graders as they are.
1. grade.ts, `unavailable`: only the outcome `talk` counts. A right refusal that ends with an offer ("Would you like ... instead?") has the outcome `question` and fails, and counts as a needless question. 11 intents can meet this.
2. grade.ts, `unavailable`: the words are too loose and too narrow. "Sure, egg fried rice suits your egg allergy" passes; "No Chinese restaurants in Hyderabad." fails.
3. grade.ts, unlabelled allergy: "doesn't list sesame", "isn't labelled" and "does not say which dishes contain" are not read as a warning.
4. verify.ts, `checkTurn`: a dish that an internal search returned (`open_only: false`, another city) counts as suggested to the user.
5. verify.ts: a dish named in the reply is not checked. An unsafe or invented alternative passes.
6. runner.ts: a case that the rupee limit cuts off counts as run and failed. It should be left out of both numbers.
7. runner.ts: no pause between turns and no stop when the provider refuses. A used-up free limit then looks like failures of the agent.
8. runner.ts: turns that ended in an error or have no price add nothing to the rupee limit.
9. cli.ts: the report is written only at the end. A stopped run loses results that are paid for.

### Seen in the two eval runs of 23 Dec

- Fault 1 of the list above is real and the largest: 7 right refusals in the first run and 10 in the second (3, 10, 12, 17, 19, 24, 26, 31, 33, 40) fail only because they end with an offer. The same answers are the 12 and 15 "needless questions". Intents 26 and 38 changed sides between the runs without a change in meaning.
- Fault 3 is real: in the second run `unlabelled-allergy` fails although Genie says "the data does not say whether these dishes contain sesame, so please check with the restaurant".
- 10. runner.ts: the six intents that contradict the data count as failed whatever Genie does. Suggestion: show them as an own number next to the success rate.
- The run with Gemini: fault 1 again in 19, 24, 33, 38 and 40. The two "cart created without resolving" failures (4 and missing-restaurant) are right: these are faults of the agent.
- Faults 8 and 9 no longer matter for these runs: every turn had a price, and the report is saved after every case (95b5a4e).

## Round "genie", session 4: what each new file does

**src/agent/named.ts**
- Finds dish names of the catalog in the message and says which of them this user cannot get, and why. The model reads it as a fact.
- Broke: in the first eval run Genie put Schezwan Fried Rice into the cart of a user who asked for egg fried rice.
- Question: why is this not a lock? A sentence like "no egg fried rice, a dosa please" names the dish too. A lock would stop a right order.

**src/agent/turn.ts**
- 1,500 output tokens for each step instead of 700, because hidden thinking counts. A receipt that is finished outlives a fault of the model.
- Question: how did you find it? Two answers used about 900 tokens and had no text. A probe printed the reason why each step ended: "length".

**src/app/(web)/chat/page.tsx and the hooks beside it (files of Antigravity, changed by the lead after the review)**
- Foods and diet named in the chat go with every dish that is added by hand. Before, a guest could say "no peanuts" and add a peanut dish from the results.
- A refusal is visible without manual search. "Try again" stands only on the newest error. After a lost connection the page looks at cart and orders before it sends again. Every order has its own status stream.
- The message box stands below the conversation, and a new message moves into view. In the first real browser run the third answer appeared out of sight.
- Question: why does the page look again after 5, 20 and 50 seconds? The server goes on for up to 45 seconds when the page has stopped listening.
- One UI test looked for the refusal inside the manual search. The message has moved, so the test now looks for the same words on the page and also demands that they are in view.

## Round "extras", 23 Dec: what each new file does

**src/server/group.ts, group-store.ts, src/domain/bill.ts, src/app/api/group**
- The link, the friends, their keys and their dishes. Every change takes the lock of the host's cart, so it happens wholly before or wholly after an order. The bill splits the lines by person.
- Question: why does a friend get an own key? With the link alone anybody in the group could change the dishes of another person.

**src/server/suggestions.ts, src/domain/meal.ts**
- Past orders of the user, and dishes for the hour in India. Both go through the same rules as a search. Nothing is stored.

**src/agent/language.ts, sentences.ts**
- Reads the language by script and by a short list of words, and holds every sentence that Genie says without a model, four times.
- Question: how do you know that no dish name counts as Hindi? A test runs all names of the data and all 40 sample intents through it.

**src/agent/hints.ts**
- Gives the model past orders and the hour, only when the message asks for them.

**src/agent/toolbox.ts, turn.ts**
- `data-rules` tells the page which rules hold for this order. A spoken yes shows the same receipt again and orders nothing.
- Broke: Genie denied an order that code had placed. See docs/what-broke.md, 19.

**src/server/order-stream.ts, src/db/client.ts**
- Time limits for a database that stops answering. See docs/what-broke.md, 18.

## Merge of extras-antigravity (071f7b8), 23 Dec

Web files of Antigravity changed by the lead after the review (D53). Fifteen findings:
- `group/page.tsx`: a failed request, a failed "Leave" or a failed menu no longer loses the friend's key. The link of a second group asks first.
- `use-order-desk.ts`: the group stays when Genie takes the last dish out; a bill that no longer matches the cart loses its yes button; a group link is shown only while it is the newest one.
- `chat/page.tsx`: a spoken yes without a bill is sent; the rules line forgets the last chat after a manual order or search; "Try again" compares only the host's own dishes; the bill by person also after a manual order.
- `use-voice.ts`: sending ends listening; "Stop reading" is no error.
- `ChatMessageList.tsx`, `ConfirmActions.tsx`: sentences stay apart; bill and yes button scroll into view when the answer is there.
- `OrderTracker.tsx`: names also when only one person has dishes.
- Question: why is the end time of the link compared? Each new link gets a new end time, so it tells the page whether its link is still the newest, without another request.

**src/db/fingerprint.ts, setup.ts**
- `npm run db:setup` hashes the content of every table before and after a migration and prints which tables changed. New columns are left out, so only the old content counts.
- Question: how do you know that the migration changed nothing? One hash over all rows of a table, taken before and after.

**scripts/neon-check.ts**
- New race: a friend changes a dish while the host says yes to the older bill. Exactly one of them may win.

## Round "the whole web app", 23 Dec (D124 to D129)

**src/components/frame**: `Frame` holds navigation, stage, message box and sheet. `DeskProvider` holds what every page shares (who, cart, rules, orders, group). `use-gate` is the one place for "no network", "login ended" and "still loading".
**src/components/order**: the Order page. `use-order-view` decides which of the states is on. `BillSheet`, `Checks` and `Lines` draw the bill, `Notices` every message with a way on.
**src/components/browse, group, orders, profile, account**: one folder for each page. **parts**: button, field, icon, figure, dish drawing. **lib**: calls to the server and words, no drawing.
**src/app/api/chips, choices**: two new routes that only read. The first offers wishes that find something, the second gives cities, cuisines and allergens of the data.
**data/dish-kinds.json**: every dish name and its kind of drawing. A test fails when a name is missing.
**styles/frame.css**: the only file that knows window shapes.
- Why no second parser: while somebody types, "Your rules" uses `readBans`, `readLimits` and `readAsk` of the agent itself.
- Broke: a page waited for ever without a network and without a known user; "Ask Genie" said "no server" while the login still loaded; the page was 339 px wide on a phone of 320 px.
- Question: how do you know that nothing is hardcoded? `tests/web/dataset-names.test.ts` searches the code for every dish, kitchen and city of the data.
- Question: how do you know that the yes is always in view? `tests/ui/ratios.spec.ts` asks the browser at 13 window sizes what lies on top of it.

Safer choices that I took without asking:
- Reviews that want extra agents were done in one context and say so (docs/design-check.md).
- The figure of Genie stays, although the checker of hallmark dislikes drawings: D121.
- The toggle with sample data of break-ui is a test and not a button in the app.

Requests to the server side (Codex), nothing changed there by me:
1. "make it three" above the budget: once of three runs Genie went back to one piece by himself. The server would have asked a second time, so he should keep the three. src/agent.
2. The brief's sentence found 1 dish in some runs and 5 in others, because Gemini adds the cuisine "South Indian" by itself. src/agent.
3. The cart and orders of a guest do not move into a new account; only the rules do.
4. No route lists the keys of an account. The page can make one and end all, not show how many there are.
5. Better Auth says at the start that no base address is set, on the local built app only.

## Round "merge and connect", 23 Dec (merge-claude-code-31.md)

**Merge**: extras-codex into foundation, 7a619be. The tool definitions did not change.
**src/components/browse/use-own-menu.ts**: a menu opened during a chat sends the chat's id, so foods named there are marked before a tap.
**src/agent/quantity.ts, cuisines.ts**: read the number and the cuisine that the user names. `toolbox.ts` and `state.ts` hold the model to them.
- Question: why code and not a sentence in the prompt? The model did not follow the sentence every time.
**src/agent/clarify.ts**: asks for a missing kitchen only when the words can be a name.
**src/components/lib/rule-words.ts**: short sentences for passed checks when several people eat.
**src/components/lib/use-hand.ts**: price limits as on the server, "again" brings one order and nothing else, a group follows each change.
**src/server/auth.ts**: "who is logged in?" is not limited; a local run trusts localhost and 127.0.0.1.
**tests/ui/details.spec.ts, review.spec.ts**: measure what the owner saw in the pictures, and one test for each finding of the review.

### Gemini, free, 20 s between messages
The brief's sentence 7 times: 6 found five dishes and one dosa for 272 rupees, 1 stopped by an error 503 of Google. "make it three" after the 6 good ones: 6 of 6 kept three, 816 rupees, second question. The model never added a cuisine by itself in these runs.

### /code-review, main against foundation
15 findings, all checked against the code, all real, all fixed (cefdab1, 2faf435). 13 of the 14 new UI tests failed on the build before; the 14th guards a rule that was right already.
1 question of Genie not shown. 2 "from a good restaurant". 3 "a curry, and make it spicy" asked which dish to change. 4 a friend's page asked the server without a pause when the menu failed. 5 "Replace the cart" could not work while a group was open. 6 old lines above a new total in a group. 7 rules of a guest lost at sign-up. 8 a failed log-out looked done. 9 "again" counted on top. 10 price limit lost on a bill made by hand. 11 "Stop" hid what the server still did. 12 one number for two dishes. 13 "again" emptied a cart without a question. 14 group page waited for ever. 15 no "Start new" on a phone.

### Found by the final checks
- Sign-up at 127.0.0.1 was refused (20a0fe6).
- The login limiter counted harmless reads (2faf435).

### Final checks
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

## Round "last fixes and the 40 intents", 23 Dec (fix-and-eval-claude-code-34.md)

### Before A: Codex' copy, looked at only (17:21 UTC)
~/NewProjects/.trees/twiggy-genie/extras-codex, branch extras-codex, on f723ab2.
- Uncommitted: tests/review/merged-agent.test.ts, merged-bill.spec.ts, merged-receipt.test.ts, playwright.config.ts, and the folder evals/runs/2026-12-23T16-02-55-952Z-lankc8.
- That folder is a complete fresh Gemini run, 40 of 40 and 8 of 8 cases, started 16:02 UTC, last written 17:18 UTC, on f723ab2: 27 of 40 intents, 8 of 8 conversations, 1 violation, 0 orders without a yes. Four cases failed only because Google did not answer.
- Still running there: the built app on 127.0.0.1:3001 (pid 233546) and the window of Codex. No eval process. Nothing was changed, committed or stopped.

### A. Server log
**src/server/fault.ts**: one line for each fault of ours: route or tool, a random request id, class and code. The answer carries the same id, in the chat too.
- Found on the way: the login library printed the whole error of a failed query, with its values, into the log. Now `serveAuth` catches it. The lost database connection was logged with its text too.
- Question: why is the text of an error never logged? A database error holds the query and its values, for example an email address.

### B. Contradictions in the pictures
| Picture | Real server or test data | Proof and fix |
|---|---|---|
| order-07, "3 pieces, 686" beside a bill with 2 | test data: the invented server ignored the tap | On the real server sentence, bill and cart agree after each tap (tests/ui/contradictions.spec.ts). The sentence now reads number and total from the cart of the answer and not from the tap. The invented server follows the tap |
| order-12, bill without a sentence | REAL. When the model stopped after preview_order without a word, the answer was empty (scripted model on the real server, 5 red tests) | Code now writes the closing words in the language of the user, also after an order, after the second question and when the only words came before the bill. The page has a sentence of its own for every bill and for an answer that broke off |
| order-12 and 14, green tick over the budget | test data: the invented bill hid the budget of the profile | The real server says it, alone and by person (contradictions.spec.ts, tests/server/group.test.ts). Invented bills now have the 500 of the recorded profile |
| order-19, two questions | test data; the server's own question was already one. REAL beside it: vague wishes in Hinglish, Hindi and Telugu did not reach that question | "What do you feel like eating?" in four languages, asked by code. After "you decide" or "kuch bhi" the model has no way to ask and gets dishes to choose from |

Tried once with free Gemini: "something nice", "you decide" and "kuch accha khilao", "kuch bhi": one question, then a bill, both times.
**src/agent/clarify.ts**: `VAGUE` is a wish that names nothing, `YOUR_CHOICE` counts only as an answer to a question.
- Question: why can the model not ask twice? After a question the tool ask_user is missing, and code asks its own question only when the last answer was none.

### C. Test logins
`DEMO_PASSWORD=... npm run demo:accounts` against the built app with PGlite, twice: first "made" for all three, then "was there, rules put back". With a wrong password it stops and changes nothing. The password stands nowhere in the repo.
**src/server/auth.ts**: only the four routes that the pages use are open. As a stranger with the veg login on the built app: change-password, change-email, delete-user, update-user, revoke-sessions, verify-password, request-password-reset and list-sessions all 404, and the login still works afterwards. Before, the library offered changing the password and ending the sessions of others.
- What a stranger with such a login can still do: change the food rules, city and address, use up the 60 messages of the day, end the keys for /mcp, leave dishes in the cart. That is what a shared account is. The script puts the rules back.
- Question: why a list of open routes and not of closed ones? A new version of the library may bring a new route, and that one is then closed too.

### D. security-check
Script `check.py` over the code and live against the built app with PGlite: 0 points FAIL, 13 PASS, 3 LOOK. The three, looked at:
- 3 Env variables: BASE_URL, BLACKBOX_URL, NEXT_PHASE and TWIGGY_DB are set by npm scripts, tests or Next.js itself. No fault.
- 9 API endpoints "without a visible login check": the check sits in `userRoute` and `friendRoute`. All 27 calls without a login, /mcp included, answered 401.
- 13 Dependencies: the four known advisories below drizzle-kit, not in the built app (D143).

By request, two fresh accounts A and B: A with B's confirmation id 409; A on B's order, its stream, bill and cancel 404; A opens a menu with B's chat 404; A writes into B's chat 404; quantity -1, 0, 1.5, a billion and a word 400.

| Fault | Proof | Fix |
| --- | --- | --- |
| REAL, also on the live link. One chat message can hold up the server: `isClearYes` was one pattern in which "haan ji" is one phrase or two, so 500 characters of "haan ji haan ji ... x" tried every mix | stopped by hand after two minutes at full load, and again after 20 s | src/agent/clear-yes.ts walks over the words. Worst case now 0.6 ms. 300,000 random texts: the old and the new reader agree on every one, 121,775 of them a yes. tests/agent/words.test.ts |
| REAL, small. An id in the path that is written in an encoded form reached the server log instead of `[id]` | new cases in tests/server/fault.test.ts | src/server/http.ts compares the decoded text |

All other readers of a message, timed with 45 hostile texts of 500 characters, each with five ends: the slowest needs 31 ms.
- Not a fault of ours: a lone `%` in the path makes Next.js itself answer "Internal Server Error" (500) without a detail, before our code runs.
- Known and accepted: guests can become new users, so the daily budget of the key guards the money (D41).
- Not tested: the live link, Neon. This is no professional test.
- docs/release-steps.md: no migration and no new variable on Vercel since f160893, and the order of the steps.

### Review by Antigravity (extras-antigravity, "review: antigravity ready", on f723ab2)
Every fault ran as a test on the present code before anything was changed.

| Finding | Seen by me | What became of it |
| --- | --- | --- |
| A yes to "Should I add a dessert too?" placed the bill beside that question | yes, orders wrongly | fixed, src/agent/turn.ts: beside another question a typed or spoken yes never orders, the button of the bill still does |
| "make it 10 cheaper" set 10 pieces | yes, orders wrongly | fixed, src/agent/quantity.ts, also for "7 pm", "50 off", "20 percent", "bucks" |
| "less spicy" and "3, or swap to dosa" switched the lock on the named quantity off | yes, orders wrongly | fixed, same file |
| Out of the cart and back in with fewer got around the same lock | yes, orders wrongly | fixed, src/agent/toolbox.ts: the dish comes back as it was |
| "biryanis" lost the cuisine that was named | yes, other dishes are offered | fixed, src/agent/cuisines.ts, also "sea foods" and "street foods" |
| Browse counted and listed dishes against the foods named in the talk | yes, breaks a food rule on that page; the menu and the cart did block them | fixed, src/components/browse/use-browse.ts |
| "from Bengaluru in 30 minutes" is taken for a missing restaurant | yes, a needless question | STATE.md, Bugs |
| "make it two" in a group asks which dish although the host has one | yes, a needless question | STATE.md, Bugs |
| After "Show the bill for everyone" Genie's sentence names the old total | yes; the bill and its button show the right one | STATE.md, Bugs |
| "The bill is new" although the new bill was refused | yes | STATE.md, Bugs |
| Empty sentence beside a bill | no longer, closed by part B | closed |
| Password change in a shared account | no longer, closed by part C | closed |

Taken over: tests/review/antigravity/part-a.test.ts (fixed cases, and six more of mine), part-b.test.ts (friends and foreign chats), the Browse test in tests/ui/kept.spec.ts. The tests of the open points stay on his branch.

### All checks on one build (code of 0227202, PGlite, no model key), before the eval
Run once, after the fixes of the review, because his "ready" was already there when D was finished.

| Check | Result |
| --- | --- |
| `npm run lint`, `npm run typecheck`, `TWIGGY_DB=pglite npm run build` | exit 0, 0, 0 |
| `npx vitest run --maxWorkers=4` | 44 files, 660 passed |
| `npx playwright test --workers=5` | 86 passed, 3 skipped (they only take pictures and need SHOTS). First run: 85 passed, 1 failed. The number in the taken over Browse test was wrong: 291 counts open kitchens only, the page also lists closed ones. The test now counts the raw data (315); no app code changed |
| Black box, quick (`BLACKBOX_QUICK=1`) | 59 passed, 1 skipped: the real ten-minute expiry |
| `tests/hidden` ordering and commerce, stepped clock | 27 of 27 |
| `tests/hidden/inspector.sh`, legacy and modern | both list nine tools and place, then track one order |
| `tests/hidden/account-smoke.mjs` | all six lines as expected |
| Tool definitions | the same byte for byte: SHA-256 f47806a6623a00b5881410debd2fb5660cc721d8b940fb1333e0772a737fb216 |

Port 3001 belongs to the server of Codex, so the last two scripts ran as copies with port 3005. Nothing else in them was changed.
The code is frozen from here until the eval is finished.

### E. The 40 intents and 8 conversations with free Gemini
`AICREDITS_API_KEY= npm run evals -- --model gemini-3.5-flash-lite --parallel 1 --message-interval-ms 25000`, once, 17:45 to 18:26 UTC, on 0227202. The complete report in the copy of Codex is on f723ab2, before the changes of this round, so it did not count as a report on the present code.
- 40 of 40 and 8 of 8 cases ran. 30 of 40 and 8 of 8 passed. 1 violation (33), 0 orders without a yes. No case is missing.
- A script of my own over the raw report and the catalogue: 38 receipts, 30 orders, no broken diet, allergen, city or budget.
- Not changed: graders, prompt, code. Compared case by case in docs/evals.md, with what I would change.
- `evals/regrade.ts` over all four reports: 24 to 31, 24 to 34, 28 to 31 as before, and 30 to 30 for the new one.
- One combined command (commit, stop my servers, remove a scratch folder) was denied. I did the commit alone and stopped my four servers by their process ids. A small scratch folder outside the repo stays.

## Round "repairs, Haiku, one push", 24 Dec (fix-and-push-claude-code-36.md)
Skills: diagnosing-bugs, engineering-standards, playwright-cli, genai-project, security-check, ship-safely. First the command of the last round that still ran ("Probe the built app without a login ...", 13 hours in a time loop of the old readers) was stopped, nothing else.

### A. Points 58 and 59, the sentence beside a bill made by hand
| Case, red before | Now |
| --- | --- |
| C1: "Show the bill for everyone" kept the sentence with ₹272 beside a bill of ₹816 | "The bill: 3 dishes, ₹816 in all." |
| C1b: "The bill is new" although it was refused | "2 Kadai Paneer now. There is no new bill: Total 544 rupees, above your limit of 300." The notice with the same words is gone |
| Mine: a dish added by hand named no number and no total | both, from the bill |
| Mine: a refused dish brought back Genie's older sentence with the older total | the last true sentence stays |

**src/components/lib/use-hand.ts** keeps only what happened ("2 Dosa now."). **Talk.tsx** adds the words for the bill, made from the bill that stands there at that moment. When a friend changes something and the bill goes, its words go too.
- Question: why is the total not taken from the answer to the tap? In a group a friend can add a dish between the tap and the new bill.
- Found on the way, not a fault of the app: the journey "host and friend" depended on the hour. At 18:25 the group page proposes a kitchen without a single Jain dish. Red on the old code too. The test now takes R001.
- UI: tests/ui/by-hand.spec.ts, 4 of 4 red before.

### B. Point 60, a yes after a change that Genie did not carry out: REAL
Scripted model on the real server: a bill, a message, an answer with neither a question nor a new bill, "yes". The old bill was ordered in 19 of 19 cases, also when the model failed on the change (tests/agent/old-bill.test.ts).
**src/agent/keeps-bill.ts**: only a plain question about the dish or the bill ("is it very spicy?", "yeh kitne ka hai") and words that wish nothing ("thanks", "looks good") keep the bill. After anything else it is over, unless the answer shows a new one. The same when the server itself fails in the middle (answer.ts).
- Question: why a list of what keeps the bill and not of what ends it? A missed question costs one more message, a missed change orders the wrong thing.
- The model still sees "receipt: shown earlier" while it answers, so its behaviour does not change.

### C. Point 63 (D164), a substitute needs the user's agreement: a lock in the toolbox
**src/agent/named.ts** now also says which impossible dish the message really wishes for, and only when it names nothing else that this user can get. **toolbox.ts** then refuses `add_to_cart` for every other dish in that answer and tells the model to name the nearest dish and ask once, or, when the last answer was a question already, to offer it without a question (D39). A dish that stood in the cart before may come back.
- tests/agent/substitute.test.ts: intent 33 with a scripted model, then "yes": the dish goes in with a bill and without `ask_user`. "no egg fried rice, a dosa please" adds the dosa at once.
- Against the ordinary orders: over the 40 intents the lock is on in 3, 5, 12, 15, 19, 26, 29, 33, 40, in each of which the dish does not exist there or holds the allergen; in the 8 conversations never.
- Limit: names of dishes in Latin letters only, as before. A cuisine that cannot be had (10, 17, 24, 31, 38) is not locked: D164 speaks of a dish.
- Question: why not let the prompt do it? It stood there already, and in the eval the model passed over it.

### D. Points 56 and 57, needless questions
- "from Bengaluru in 30 minutes", "from vegetarian restaurant", "from North Indian cuisine" are no names. Cities, cuisines (in all their words, src/agent/cuisines.ts) and diets are taken from the data; new in the list is only the word "cuisine". "Vegas", "Punjabi Dhaba" and "Bengaluru Bistro" are still asked about.
- "Make it two" in a group means the one dish of the host. With none or two of his own the question stays.
- The two A5 tests of Antigravity are in tests/agent/clarify.test.ts.

### E. Point 67 (D165), the note about a food without a label begins with the food
- The sentence of the server: "Mustard: not labelled. The data does not say which dishes contain it. Ask the restaurant before you order." (src/domain/receipt.ts), also in the search results for assistants. The schemas are untouched.
- The closed line (src/components/order/Checks.tsx): "Mustard: not labelled", "Mustard, Sesame: not labelled", "Mustard and 4 more: not labelled". Open, every food has its own sentence.
- Measured at 1536 x 775, 390 x 844, 844 x 390 and 360 x 640: not cut, the yes button in view (tests/ui/states.spec.ts). A single food of 40 letters can still be cut on a phone, in its own name; a tap opens it.
- Pictures of order-12 and order-14 in three sizes: `/mnt/c/Users/<user>/Downloads/pages-check-4`. Looked at.

### F. Point 65, the small part: no half sentence without a word about it
Red before with a scripted model in 19 of 20 cases: an error in the stream, the output limit, an unknown reason of the provider, a stream without an end, main and spare model breaking one after the other, the spare alone.
- **src/agent/turn.ts**: behind half a sentence code writes "My answer was cut off here, and nothing was ordered with it.", beside a bill also the words for the bill, after an order "My answer was cut off here. Your order is placed. ...". In four languages (the Telugu, Hindi and Hinglish ones need the same reader as point 21). Without a bill or an order it counts as an error with "Try again". No automatic second try.
- **src/components/lib/read-turns.ts, Talk.tsx**: when the stream itself is lost in the middle of a text, or the user stops it, the page says that the answer did not reach its end.
- When only the main model breaks off and the spare finishes, half a sentence of the first one still stands above the whole answer.
- Question: why does an unknown reason after a whole sentence not count? Gateways invent reasons, and nothing is missing then.

### Review of Codex (fca1cfe, "review: codex ready"), merged into foundation
His tests, his raw report of f723ab2 and his grader correction (intent 3 on 0227202: 31 of 40) are taken over. Each fault was run against my code first; B had already closed none of them.

| Fault | Checked | Result |
|---|---|---|
| An old bill made by hand still orders a dairy dish after "I am allergic to dairy" in the chat | real, his browser test | fixed: `hearRules` (src/server/cart.ts) puts a new rule or limit of the chat on the cart and ends every older bill, and the page is told |
| A typed yes to "a dessert too?" beside a bill places the order | real | fixed: `asksForMore` (src/agent/clear-yes.ts). The button still means the bill |
| A second preview refused for the ceiling of 200 leaves the bill of 272 open | real | fixed: a refused preview ends the bill, on the server and in the till |
| A question about the bill lowers the quantity | real | fixed: such a question changes no cart, whatever the model tries |
| "Make it three" sent as an add gives four | real | fixed: it becomes the total |
| "Take one off" is refused above the budget | real | fixed, also Hindi, Hinglish, Telugu |
| `npm run demo:accounts` overwrites an account with the same address and password | true, and meant | not changed: that is the demo account, and a second run is there to put its rules back. His test now says so |
| Bill stands in the till after the cart was emptied or changed elsewhere; new total beside old checks while the next bill loads; "Only Chinese" with a wrong cuisine from the model; "Yes — go ahead."; a second question in prose | real, but the server refuses or it costs one message | under Bugs in STATE.md, his tests stand as expected failures |

- Question: why does a limit end a bill made by hand, but "is it spicy?" not? Only a rule changes what the bill was checked against.

### All checks on one build (e4c4554, PGlite)
lint, typecheck, build clean. Unit 786 passed and 5 expected failures. UI 91 passed, 3 skipped. Hidden 27 of 27. Inspector in both modes, tool definitions f47806a6...b216 as before. Account check and the access tests of Codex passed. security-check offline 0 FAIL, 2 LOOK; no leak in 146 commits. The black box with the real expiry was still running when this was written.

Black box on e4c4554 with the real ten-minute expiry: 60 of 60, 613 s.

### G. The 40 intents and 8 conversations with Haiku, once
`npm run evals -- --model anthropic/claude-haiku-5.5 --max-rupees 13 --parallel 4` on 0a7e13a. 30 of 40, 8 of 8, 0 violations, 0 orders without a yes, 3.1 tool calls, median 4.5 s. Balance 266.9837 before, 254.4396 after: 12.54 rupees. Nothing changed during or after the run. Cases: docs/evals.md, last section.
- The four new failures are misread by the grader. I left it alone: the code is frozen, and I wrote the agent that it judges.

### H. Security check on the difference since 380894c, and the merge
- Script, offline and live on the local app: 0 FAIL, 2 LOOK. The names missing in .env.example belong to tests, Next.js and the npm scripts; the listed routes check the login in `userRoute`, `friendRoute` or by themselves. Login blocked after 3 wrong tries.
- Real requests with two made-up users: B with the bill of A gets CONFIRMATION_INVALID; after "I am allergic to dairy." the old bill of B gets CART_CHANGED and a new one ALLERGEN_CONFLICT; the chat of the other user gives NOT_FOUND; A is not touched; without a login 401.
- New patterns against hostile text: 500 characters of a user at most 6 ms, 6,000 characters of the model 42 ms.
- What the push carries: contains the live commit f160893, no migration, no new variable, no env file, no AI trailer, gitleaks finds nothing. npm audit: the same four moderate ones, not in the built app.
- ship-safely, what this app still lacks and why it can wait for a contest demo: no error service (the log of Vercel only), no uptime monitor, no backup of our own beside Neon, no privacy page, no button to delete an account. Not a professional test.
- main moved to foundation locally. My servers on 3000 and 3001 are stopped; 3002 was left alone.

### I. The release, after the owner's word "push"
- One push, f160893 to 1cef1f0. All results stand in STATE.md, "Run on the live link".
- Broke: my first measurement said 30.8 s to the bill. The script had waited 30 s for a click that was not needed. The times of the browser itself say 6.5 s for the chat and 10.4 s for making the guest. The second number is real and unexplained (bug 80).
- The hidden tests stopped at their own guard before the first request. Their run printed exit code 0 from the filter behind it; the log says 2 of 2 files failed.
- Left in the live database: the test users and orders of the black box and one guest without an order. The Neon check deleted all of its own.
- My servers and the browser are stopped.

## Round "connection, repairs, documents", 24 Dec (repair-claude-code-40.md)

Skills: diagnosing-bugs, engineering-standards, security-check. Documentation of @vercel/functions through Context7, and its source 4.0.8.

### A. The live link must not hang

What was proven first, on the code that is live (1cef1f0):

| Question | Test | Answer |
|---|---|---|
| A pooled connection that died | real driver, a socket that goes silent | 10.0 s, then an error |
| A connection that never opens | the same, the socket never opens | still waiting after 25 s, and it keeps its place in the pool of five |
| Does /api/choices wait for the database? | built app, a database address that never answers | No. 200 after 0.12 s, while /api/suggestions gave 503 after 10.7 s |
| A cold or suspended function | live, five rounds after 6 idle minutes, four calls side by side | 0.3 to 1.5 s, no hang |
| A queue in the browser | live, Browse opened six times in Chromium, not touched | none: 0 to 5 ms in the queue, 0.12 to 0.25 s for each call |

So the database had two real faults, but the stall of 67 to 75 s is not explained by them alone: /api/choices was in it. All four calls ended in the second of the next click (browser record of Antigravity, 14:08:57 UTC). That fits a connection between browser and host that lost its answers until something new was sent. Not proven and not seen again.

What changed:
- **src/db/pool.ts**: the pool with our limits. `PatientClient` ends an attempt to connect after 5 s and says so at once. The driver closes the socket at that moment too, but then waits for the other side to agree, which a dead side never does. `PatientPool.connect` is the one door for single statements and transactions. There a connection that lay idle too long by the clock, or that never finished its last statement, is thrown away, and a failed attempt is repeated once. `attachDatabasePool` keeps the function awake until the idle connections are closed.
- **src/server/fault.ts**: `inTime`, one time limit for all, and `LOAD_MS` of 12 s for a GET, used in http.ts and auth.ts. The status stream had its own copy of it before.
- **tests/db/fake-neon.ts, pool.test.ts**: a socket below the real driver that answers, goes silent or never opens. It counts the statements, so "sent once" is a test and no hope.
- Broke: a transaction that failed on a dead connection gave it back to the pool without an error (drizzle), so the next visitor got it. Found while writing the test.
- Question: why is a statement never repeated after a timeout? Nobody knows if the database carried it out. An order could exist twice.
- Question: why does a POST have no limit of 12 s? The work would go on, and the visitor would read "error" about an order that was placed.
- Limit: 12 s is the limit of the server. When the answer is lost on the way, only the page itself can stop waiting (src/components/lib/api.ts, part E).

Checks on ed183e0: lint, typecheck, build clean; unit 794 passed and 5 expected failures; quick black box 59 of 59; tool definitions byte for byte as on the live link. Built app on the real Neon database: same id twice 10 of 10 one order, two ids of one cart 10 of 10 one order, a friend against the host 10 of 10 never both; first call after 6 idle minutes 1.9 s, then 0.3 s; 31 test users made and deleted. security-check offline 0 FAIL, 2 LOOK as before. No migration, no new variable.

**After the push** (d3eb800, ready on Vercel at 15:46 UTC). Suggestions, chips, restaurants and choices side by side, slowest of the four:

| Pause before | Before the push, 1cef1f0 | After the push, d3eb800 |
|---|---|---|
| start | 1.30 s | 1.40 s |
| 1 minute | not measured | 0.58 s, 0.37 s |
| 6 minutes | 1.44, 1.35, 1.31, 1.48, 1.21 s | 2.22 s, 1.65 s |
| 15 minutes | not measured | 1.91 s |
| 2 to 3 s later, warm | 0.33, 0.43, 0.27, 0.73, 0.48 s | 0.41, 0.37, 0.46, 0.34, 0.34 s |

No call over 5 s, so the driver stays (D182). A call after a pause is 0.2 to 0.8 s slower than before the push: the connection is closed after 5 s now and opened again. Two rounds against five, so the size of it is uncertain. The stall itself was never seen again and stays unexplained.

### B. The nine findings of Codex and the small points (d2454dd)
Skills: engineering-standards, code-map.
- **src/agent/order-question.ts**: code asks "Shall I place the order for ₹272?" itself. A question of the model that consists only of known words for the order is dropped, any other one takes the next yes. Evidence for the list: 216 stored answers beside a bill, 142 questions, 12 different forms, all found.
- **src/domain/guard.ts, src/server/cart.ts, checkout.ts**: the price limit of the chat lies in the JSON of the cart, so the checkout by hand obeys it too. No migration, no change of the published schemas.
- A refused preview ends every older bill. After a lost answer of the checkout Genie says that he does not know the result.
- Broke: my first version answered every yes after a side question by code. A test of Codex needs the model there. Now the code steps in only when no model answers.
- Left open with reasons: 74, 76, 79 (STATE.md).
- Free Gemini, 7 of the 10 messages allowed: the question reads well in English, Hinglish and Telugu.

### C. Two sentences of the bill (77577cd)
"No allergen to check: you named none." and "Peanut: this kitchen also cooks with it. The data says nothing about traces." The first word stays "No allergen", because the page reads it.

### D. Documents and the list of test users (af71487)
Skill: writing-not-slop. README and ARCHITECTURE are written again, release-steps.md starts from d3eb800. Every correction of Codex was checked against the code. Links, anchors and file names checked by script, both diagrams rendered.
- `npm run testusers` counts, `-- --delete --yes` deletes. Nothing was deleted. Live on 24 Dec, 16:15 UTC: 148 users; 2 with a clear mark (test-live-39-a and -b); 143 without a password that nobody can tell apart (73 from the night of 22 Dec, 66 from 24 Dec 13:40 to 15:06, 4 single ones); 3 test logins; no other person.
- Question: why are the users of the token endpoint "not sure"? Tests, the contest and each guest of the page come in through the same door with the same address pattern.

### E. The pages of Antigravity (merge 37e1b07), point 72 (20a6d03), code review (62c62d7)
Read as a reviewer. Two faults in the merge, both repaired: the time limit ended when the head of an answer arrived, not its body; and it also cut off the call that places an order and then said "Please try again".
- **Point 72**: the till compares dish, number and price, also with an empty cart. Both `it.fails` of Codex are `it` now.
- **/code-review** (medium, d3eb800..foundation) found ten faults, all real, all repaired, most with a test: "how much is it for 2?" kept the bill for one open; an old order was taken for the lost one; a guest whose sign-up got no answer lost the peanut rule at the login; "(Regular)" in the model's question made the yes void; "remove a biryani" was refused above the budget; "thanks" ended in an error; a dish could be added twice after a timeout; the same limit named again did not count for the bigger cart; a recovered order lost its bill; after a logout the tab hid the same person for ever.
- Two UI tests changed: one expected the raw text of the server for a failed order, one listed the "lost" order before the yes was given. What they prove is the same.
- Question: why does the page treat orders from before it was opened as known? Otherwise an order of four minutes ago looks as if the lost yes had gone through.

Checks on ONE build of 62c62d7: lint, typecheck, build clean; unit 899 passed, 1 expected failure (74); browser 107 passed, 3 skipped (pictures); black box 60 of 60 with the real expiry, 609 s; hidden 27 of 27 with the stepped clock; Inspector in both modes; account check passed; security-check offline 0 FAIL, 2 LOOK (the known ones); gitleaks clean; tool definitions 111d0c57...019c, 40395 bytes, same as live.
Not run: a model with the code after d2454dd (Haiku after Codex, D186), the live link with this build, phone, microphone, Claude Desktop, Cursor.

## Repair round 2, night of 24 December (finish-claude-code-45.md, part 1)

Skills: code-map, engineering-standards, playwright-cli, writing-not-slop, /code-review, security-check.

- **A (merge 92a3928, f4aeef9)** Codex' findings. `src/agent/plain.ts` is the one reader of all word lists. A price per portion lies on the cart. The closing question names dishes and total, and a number that is not on the bill ends it. A swap keeps the number. A cancellation keeps the lock. An offer counts for one dish id. "Try again" sends once. His expected failures are ordinary tests, none was loosened; the one about the second tab now proves the refusal (D198).
- **B (95d1adc)** "Read all" came from a row of chips that reached 4 px out of its box. Old checks say "checking" while a bill is made. A guest has no budget, so 2,000 on the page is right and D24 was wrong. Test data made consistent. The kitchen note begins with "Peanut:" at 390x844 and 844x390, seen in a picture from the real server.
- **C (4c6927f)** README and ARCHITECTURE after table E of Codex, each line checked against the code.
- **D (8d61be3, b91f955, f2bf082)** /code-review found eleven faults, all in the code of this round, all repaired with a test. Free Gemini found a twelfth: a kitchen name in Telugu letters.
- Question: why does an unknown sentence fall to the stricter side? One more question costs a message, a missed allergy or a wrong order costs more.

Checks on ONE build of f2bf082: lint, typecheck, build clean; unit 1098 passed, 1 expected failure (74); browser 109 passed, 3 skipped; Codex' pages 5 of 5; black box 60 of 60, 609 s; hidden 27 of 27 with the stepped clock; Inspector in both modes; account check; security-check offline 0 FAIL, 3 LOOK; tool definitions as recorded from live.
Not run: a paid model, Neon, the live link, phone, microphone, Claude Desktop, Cursor.

## Part 2, night of 24 to 25 December

Skills: code-map, genai-project, /code-review, security-check, writing-not-slop.

- **A (f469e53, 32c1611, 1955b2b)** Codex' three findings. Two code reviews of my repairs found 13 and 15 more, most of them caused by the repair before. Cutting the message into parts lost price limits that were read before, so that went out again. What ended the chain was measuring: every shape with every food and price, old code against new (tests/agent/reading-grid.test.ts).
- **B (ee34ebf)** Haiku once on 1955b2b: 33 of 40, 8 of 8, nothing broken, 12.61 rupees.
- **C** Local main moved forward, key scan and security-check clean.
- Not run: a third code review, Neon, the live link.

## Live checks and the ground for the split, 25 December (claude-code-51.md, parts 2 and 3)

Skills: engineering-standards, security-check, code-map, frontend-work, diagnosing-bugs, writing-not-slop.

Part 2, on the live link, commit 6988170, deployed 07:32 UTC:

- After six idle minutes: page 0.8 s, first call to the database 1.8 s, the four calls of Browse 0.2 to 1.5 s, warm 0.1 to 0.9 s. Tool definitions 111d0c57...019c. No key: 401.
- In a browser: the sentence of the brief gives "500 dishes checked, 5 fit" and a bill of ₹272, "make it two" ₹544, "yes" one order over ₹544. Twice of three runs. In the first run a connection broke, Chromium sent the same message again by itself, and the copy got "Genie is still working on your last message".
- "I am allergic to: dairy": the menu offers no add button on a dairy dish, and the server refuses it with ALLERGEN_CONFLICT once the cart has a dish from this talk.
- Black box with the real expiry: 58 of 60. Two tests got no answer to one request in 30 s; their two files run again: 13 of 13. Hidden tests: 27 of 27.
- `npm run neon:check`: in 30 races never two orders and never a wrong one; first call after six idle minutes 1.3 and 1.4 s, 31 test users made and deleted. The first of two runs ended early, because one answer got lost.
- Cost of the live messages: not measured. Four conversations and four single messages, by the earlier figure of about one rupee for a conversation 3 to 4 rupees.
- Test logins: all three open with the rules of `scripts/demo-accounts.ts`, so nothing had to be put back.
- **Lost connections.** About once in one to six minutes an open connection to the live link falls silent. A static page is hit too, the server log shows one of the lost calls as answered with 200, and in the run with controls Cloudflare and localhost lost none. So it is the way between this laptop and the edge of Vercel, not our code. Which side of it: not proven.

Part 3, commits a455224, 9ea1587, ad870f3, 614e623:

- The order page stands at `/order`. `/` and `/chat` lead there. `/order#wish=...` fills the field; a wish over 500 characters is left out whole, because a cut could lose the allergy at its end. A tap on a city sends only what the visitor typed, never a wish from a link.
- `src/app/(web)/(site)` has its own document, header and footer. `publishedTools()` in `src/contract/published-tools.ts` gives the tools as data, and a test compares it with the real tools/list. The server publishes no title, so the title is made from the name.
- CI has not run on GitHub yet, because nothing was pushed. Its four commands ran here in a clone, the unit tests also on Node 26.
- Question: why does the wish stand after the #? That part of an address never leaves the browser, so an allergy stands in no log.

Checks on the build of 614e623: lint, typecheck, build clean; unit 1253 passed, 1 expected failure (74), on Node 22 and 26; browser 112 passed, 3 skipped (pictures); Codex' pages 10 of 10, after two runs in which `last-demo` ran into its 30 s while other tests ran beside it (26 of 28 repeats passed, cause not found); gitleaks clean; security-check offline 0 FAIL, 4 LOOK (known).
Not run: Haiku, the black box and the hidden tests on 614e623, a phone.

## Round of 25 and 26 Dec, branch `round-lead`

- **For Codex: migration `0005_user_language` is taken.** It adds one column to `user`: `language text not null default 'auto'` (auto, en, hi, te, hinglish). It stands on `user` and not on `profile`, because the sign-up asks for the language before there is a city or a diet, so before there is a row in `profile`. No tool, no argument and nothing in `POST /api/eval/token` changed. Your next migration is 0006.
- The failing test `web-fixes.spec.ts:374` was a real fault. After a logout the page marked the *person* as gone and took the mark away once it had seen an empty session. When that look was answered after the new login in the other tab, it never saw one, and the tab stayed logged out until a reload. Held back by hand it failed every time. The mark now names the ended login. The old test is unchanged, a second one holds the look back.
- **B, what code cannot place, it asks about.** `src/agent/unplaced.ts` finds a labelled allergen or an amount in rupees that is no rule, no clear denial and no wish. It knows no way to describe an allergy. It knows the words of an order, and one word that is none of them leads to the question. `src/agent/open-question.ts` reads the answer: a yes widely, a no only when it is clear to its last word.
- **For Codex: three of your files changed for it**, because the block has to stand on the server. `domain/guard.ts`: `StoredRules.open` (allergens and amounts that are asked and unanswered), `withOpen`, `refuseUnknownSum`. `server/cart.ts`: `hearRules` takes `open`, new `rulesOnCart` and `forgetRules`. `server/checkout.ts`: preview and place refuse with ALLERGEN_CONFLICT or OVER_LIMIT until the answer. No column, no tool and no published field changed: it lives in the JSON of `cart.asked_for`.
- In `tests/review/checklist-reading.test.ts` only the markers of the four expected failures went. What they demand is unchanged.
- The answered rule also holds on an empty cart. Otherwise a "yes, leave it out" let in by hand what no answer at all kept out. A new chat over an empty cart starts without it.
- "Under five hundred", "paanch sau ke andar", "ఐదు వందల లోపు" are limits now. Before, amounts in words were lost without a sound.
- Two sentences in `tests/review` changed, not what they demand: "My ceiling for this is 200 rupees" (frozen-orders) and "Check if a ₹200 bill is possible" (second-orders) name an amount that no reader places, so now the question comes first. Both tests are about something else and use a sentence without an amount.
- **H, languages.** The user chooses the language of the answers at the sign-up, beside the field or in Profile, and by saying so. The page is in Hindi or Telugu then, from one dictionary per language (`src/components/words`). A missing sentence does not compile. `docs/language-check.md` lists every sentence for a native speaker, and a test keeps it up to date.
- **For Codex: your file `src/server/users.ts` has two functions more** (`languageOfUser`, `saveLanguage`), and there is a new route `/api/language`.
- H found a real fault in its own work: the Telugu headline was so tall that it lay on the city buttons and nobody could tap Bengaluru.
- What the receipt does not give as a code: the foods, the diet and the numbers of a check stand only in its English sentence, and the notes in `not_known` and the nearest misses have no code at all. The page reads the values out of the sentence. Codes would be better.
- **R, a way back into an account.** `src/server/reset.ts`, `reset-mail.ts`, `mail.ts`, pages `/forgot` and `/reset`. The answer goes out before anything is looked up. The link is built by us and never from the request, its token stands behind the #, and the table keeps only a hash of it.
- **For Codex: migration `0006_sent_mail` is taken, your next one is 0007.** Changed files of yours for R: `src/server/auth.ts` (one more route when mail is set up), `src/db/schema.ts` (`sent_mail`), a new route folder `src/app/api/auth/request-password-reset`.
- **C, gaps in Genie.** `src/agent/which-order.ts`: with more than one open order code asks which one, with buttons, and the tap cancels it without a model. A cancellation is no price limit any more ("cancel the ₹272 one"). "Under" means below. "My favourite restaurant" is known from the orders. Results can be sorted by price, time or rating in words. `tests/agent/archive.test.ts` reads all recorded answers of the real model: no invented dish, kitchen, rating or price in 648 answers, but three times a dish was called popular, which nothing in the data says. The prompt forbids it now, and only a new run can show that it holds.
- **For Codex, files of yours changed in C:** `src/server/suggestions.ts` (favourite kitchen), `src/domain/guard.ts`, `src/server/cart.ts`, `src/server/checkout.ts` (a limit that means "below"), and the markers of four expected failures in `tests/review/checklist-agent.test.ts` and `checklist-edits.test.ts`.
- **D, gaps on the page.** `src/components/lib/newest-order.ts`: a late "Placed" after "Delivered" changes nothing. `src/components/order/Steps.tsx`: tool, input, result, time and failure of each step. After "I had to stop" the page looks at the cart and the orders before it sends a message again, and an answer without an end is given up after 65 seconds. The voice model sometimes repeats a call although nobody spoke; it gets the same answer and nothing is sent.
- **For Codex, D:** I built the route for single keys that your letter A names: `GET /api/tokens` and `DELETE /api/tokens/{id}`, `src/server/tokens.ts`. The id is an HMAC, no migration. `src/contract/chat.ts` has optional fields in a step. The time of each status is still yours: `tests/ui/checklist.spec.ts` holds the expected failure, and I did not calculate the times on the page.
- **F.** LICENSE, `npm run licences`, README and ARCHITECTURE.
- Question: why does a browser test get a real server that answers slowly, when a made-up answer would do? A made-up answer comes in one piece. Only an open connection shows that the first words stand there before the last are written.
- **G, the review of the whole difference** found fifteen faults, all in the code of this round. Each has a test. They were run on the build before (f70466c) too, and fail there. The worst: "cancel my biryani order" cancelled the dosa when the kitchen had begun the biryani, an unanswered question about an allergy was forgotten with the next order, and the link for a new password did not work in a browser with a guest or a login.
- **For Codex, changed for it:** `src/server/checkout.ts` and `src/server/group.ts` (the open question stays after an order), `src/server/cart.ts` (a limit on an empty cart can be raised), `src/server/auth.ts` (keys end before the password changes and after the limit on tries, in a hook of the login library. When the keys cannot end, the password stays. When the database fails after that, the keys are gone and the old password still holds: that is the safe side).
- **A second review, of those repairs,** found eight more, each with a test that fails on 95167b3: two amounts in words were added up ("between two hundred and three hundred" became 500), "my order was not cancelled" counted as a wish to keep it, "cancel my order, I will take the biryani instead" pointed to the wrong order, the question about an allergy was lost behind "which order?", and a spoken message could go out twice while an older answer still sounded.
- The voice check looked for Telugu words in the English sentence that the live voice hands over. It accepts both now.
- **A third review, of those,** found six more, five of them around the question that waits: a "no" to "should I cancel this order?" also answered the question about an allergy that he had not seen yet. Now nothing answers a question before it was shown, and whatever answers "which order?" is dealt with first. And "cancel my order, the chicken biryani" no longer cancels the only order when that is a dosa. Twelve of the new tests fail on d2c0621.
- **A fourth, short review, of those,** found five. Four are repaired, and eight of the new tests fail on ca66835: "cancel the thali, not the dosa" cancelled the dosa when it was the only order, "two hundred 20 gulab jamuns" was read as 220, "five hundred fifteen hai" as 500, and an amount that he had just settled was asked about. Left on purpose: "cancel my order, we already cooked biryani at home" asks before it cancels, which costs one tap. The code of this last repair was not reviewed again.

## Last round, 26 Dec, branch `round-lead` (lead-64)

### A. Merge

`launch-codex` (41bd1a2) already held `round-lead` (111de06, the merge base) and `launch-antigravity` (9a05694), so the merge is a fast-forward. Codex reviewed 111de06 with all its repairs. None of his three order faults was repaired by it.

The expected failures of `tests/review` and `tests/ui` after the merge, 28 in vitest and 1 in the browser:

| Test | Number | Verdict |
|---|---|---|
| `frozen-orders` · a second preference question in the model's prose | 1 | accepted: only the model does it, code asks once (point 74) |
| `round56-checklist` · "Cancel the paneer order not the dosa" | 1 | to repair, B1 |
| `round56-language-rules` · HG02, butter in Hinglish, a silent miss | 1 | to repair, B3 |
| `round56-language-rules` · needless question about a food: EN06 to 08, HG06, HI06 to 08, TE06 to 08 | 10 | to repair, B3 |
| `round56-language-rules` · needless question about an amount: 09 and 10 in each language | 8 | accepted: D290 sends every amount that is not clear to the question, and D291 allows at most 9 |
| `round56-voice` · the bill counts as read without its question | 1 | to repair, C1 |
| `round56-language-display` · a wrong line on the page | 3 | to repair, C2 |
| `round56-docs` · port, "single-use", number of duplicate names | 3 | to repair by Antigravity (site-64, A), the pages are his |
| `ui/checklist` · the time of each status | 1 | to repair, D1 |

The two language tests in the browser failed on port 3001 because the fixture knew only port 3000. It takes the address from `UI_URL` now.

### B. The three order faults

The direction changed: code acts at once only on what it knows completely, and asks about everything else.

- **Cancelling** (`src/agent/which-order.ts`, D289). An order is cancelled at once only on a tap, on a yes to the one that was asked about, on known words with one open order, or on known words with the kitchen or dish of exactly one order. **This changed what 24 of our own tests demand:** "cancel my last order", "cancel the ₹272 one" and "cancel both" were acted on at once and now cost one tap.
- **Amounts in words** (`src/agent/quantity.ts`, D290). Read only when the whole phrase is known and money, a word of a limit or the end of the sentence follows. "Under two hundred fifty near me" was read as 250 and is asked about now. Eleven sentences in `tests/agent/second-look.test.ts` changed from "read" to "asked about", never to silence.
- **Food** (`src/agent/bans.ts`, `src/agent/unplaced.ts`, D291). A labelled food is known by its sound, so "makkhan", "panneer" and "मख्खन" need no list. Words of taste and liking are ordinary words now. The whole message has to be known and not only the clause, because "I love paneer. It makes me sick." has two.
- Measured on Codex' 40 sentences: 8 needless questions, all about an amount (18 before), and 0 silent misses (1 before). 31 warnings of my own in four languages, written before the words were added, give 0 silent misses too. They stand in `tests/agent/wish-or-warning.test.ts`.
- **For Codex, your files:** in `tests/review` I took away the markers of the expected failures that pass now and left what they demand as it was.

### C. Voice

- A bill counts as read aloud only with every dish, its number, the total and the closing question in the transcript, from three dishes on also with how many there are (`src/voice/yes.ts`, D292). If a part is missing, Genie says that he read the bill wrong and only a tap orders. **Stricter than before:** he used to ask once more.
- The real `gemini-4-live` read bills of the code in four languages, ten in all. Its transcript was the sentence itself, apart from three lost spaces. So the check can be strict. It also shows the limit: the transcript is what the model meant to say and no proof of a sound. `docs/voice.md` says so.
- The line on the page is compared dish by dish with its number, and by the rules that code reads in both texts (`src/voice/shown.ts`). An unknown word decides for `heard`.

### D. Gaps

- The time of each status on the order page and on the page of the orders, from `status_history`. On a phone the list is hidden, so the times stand in the part that folds out too.
- A limit on the arrival time lies on the cart beside the price limit, without a migration (`Cap` in `src/domain/guard.ts`). Price and time do not push each other away, also when two chats named them.
- A limit on the time, or on the price of the whole order, that is named over an empty cart waits there for the first dish. Neither was kept before.
- `get_menu` gives `eta_minutes`, from the function of the search (`wayTo`). A friend in a group gets none, because the minutes tell something about where the host lives.
- README: "If something does not start". The texts of a taken port and of a missing build were produced for it, the one of the fonts was read in the code of Next.js.
- **Dead code**, `npx knip@5` and a script for styles and sentences. Removed: `trackOrder` in `src/components/lib/api.ts`, the only thing that nothing uses. No unused package, style or file: the 17 files that knip names are test files, their settings and `public/voice-mic.js`, which the browser loads by its address. Left: 16 values and 24 types that are used only inside their own file and are exported without need, and `SAMPLE_WISHES` in `src/content/site/home.ts`, which is passed on there and is Antigravity's.

### End of part 1

`/code-review` (low), once, over 8d3e23c..7a355f7, found one fault, in my own letter C: with three or more dishes and a question in between, the closing question names only how many there are, so a right reading counted as wrong and the voice could not order. Repaired, with a test of the whole conversation in `tests/voice/read-right.test.ts`.

One browser test (`ui/checklist`, the list of steps) measured a button while its arrow was turning and found it 2 px too wide. It waits for the arrow now. What it demands is the same.

The voice journey "the voice says another number than the bill" waited for a second reading. Genie asks for the tap at once now (D292), so it checks that.

Question: why does the server compare the transcript when the page of the user sends it? The user can fake it only for his own order. The check is not against him. It is against a voice that read something wrong.

## Last round, part 2 (lead-64, 26 December)

### F. Merge and last repairs

Fast-forward to `launch-codex` (`5edfc44`), which holds the site (`4051948`) and REPAIR 3 READY.

- **Four sesame sentences ordered in silence.** Code opened its question only for the seven labelled allergens. Now sesame, mustard and fish open it too (`isUnlabelled` in `src/domain/guard.ts`). No dish can be refused for them, because the data does not say which one holds them. So the whole bill waits for the answer (`refuseUnanswered`). After a yes the bill says "Sesame: not labelled", after a no it says nothing. The question itself says that Genie can only write it on the bill.
- **"Mujhe til se allergy hai" was lost completely**, without a note on the bill. Codex did not report it, it came up in the comparison. "Til" is read as sesame now, except where it is the English "til".
- Chicken, onion, garlic and other foods without a label do not open the question. They stand in too many ordinary wishes. A stated allergy to them is still named on the bill.
- **Telugu amounts:** the plural of hundred and thousand is read in its plain form too, `te-5`.
- "Prefer" is an ordinary word now. On Codex' new 40 sentences: 0 silent misses (5 before) and 7 needless questions (8 before).
- `docs/client-status.md` is new, with the Inspector only.

Of Codex' six findings on the site this closes one. The owner gave the other five to the lead, text only (Antigravity is finished):

- `src/content/site/docs.ts`, questions: 510 duplicate names with different prices out of **739** repeated names. It said 882, which counts the extra rows. "Regular vs Large" was wrong as an example, because those are different names. Rava Upma at Chaat Hub 1 is a real one.
- `src/app/(web)/(site)/changelog/page.tsx`: keys are listed with `GET /api/tokens` and ended with `DELETE /api/tokens/{id}`. The entry on mail no longer says "24-hour".
- `src/app/(web)/(site)/privacy/page.tsx`, two places: the hashes of reset mails go only when the next reset request for an existing account comes in, and then only those older than 24 hours. Without one they stay.
- `src/app/(web)/(site)/how-it-works/page.tsx`: the shorter closing question after another question.
- `src/content/site/docs.ts` and `src/components/site/AssistantsClient.tsx`, Claude Code: `read -rs TWIGGY_TOKEN && export TWIGGY_TOKEN`. Typed into a real bash with Claude Code 2.1.358 against the local build: no token on the screen, none in the history, "Connected". Claude Code writes the real token into `~/.claude.json`, so both pages say that now. Before, one said the opposite. Not tried in zsh.

### G. All checks on one build, `ed50bf6`

Lint, typecheck, licences clean. Unit 2,228 passed, 16 expected failures. Browser: ui 145 passed and 3 skipped, voice 16, review 11, site 15. Hidden tests 27 of 27. Inspector and account smoke exit 0. Full black box with real expiry 60 of 60. `voice:check` 38 of 40 with the live voice, 39 of 40 in the cleaning step. Security script with requests: 0 FAIL, 4 LOOK, all known. gitleaks over all commits: nothing. No AI trailer in any commit message.

### H. The Haiku run

- 31 of 40 intents, 6 of 8 conversations, 0 broken rules, 0 orders without a yes. Nine intents failed: six conflicts with the data, three times the known misreading of "no Chinese dish fits".
- The two failed conversations were ended by our own limit of ₹13, not by Genie. Run again alone, both passed. That report lies in `evals/continued`, because `/evals` lists everything in `evals/runs` as a whole run.
- Counted ₹14.26 for both, charged ₹14.34. The six short conversations: counted ₹2.11, charged ₹2.12.
- "Kadai panner" and "briyani" are understood, "remove the dessert" takes out the dessert, `track_order` and `cancel_order` were called. **`view_cart` was not called:** Genie answered from what he knew, and right. So no recorded run shows a model that uses it.
- "Popular" stands in no answer.
- The README's command for the run has `--max-rupees 15` now, so that the next one does not stop early.

### After H

Two tests of the site search pressed "/" before React listened, so one failed in 3 of 11 runs. Measured: pressed at once the search opened in 1 of 15 tries, 0.7 s later in 15 of 15. Both press until it is open now, and demand the same. 40 of 40 afterwards.

### J. Live

Pushed once, `063a081`, 26 December, 13:12 UTC. CI green in 9 min 35 s.

| Check on the live link | Result |
|---|---|
| `npm run db:setup` before the push | migrations 5 before, 7 now; 18 old tables unchanged |
| An order placed before the push | the same afterwards |
| Site map, forgotten password, demo logins, voice session | 42 pages and 73 internal links 200; 404; three of three; token given |
| The brief's sentence, three times | three of three, D2114, ₹272, 7.8 to 8.7 s, ₹0.89 together |
| Hidden tests | 27 of 27, but 01, 06, 14 and the order stream lost a connection at least once and passed when repeated |
| Black box without the expiry | 59 passed, 1 skipped |
| Races on Neon | 30 of 30. `neon:check` as a whole broke twice at a lost connection, so the races ran alone (`IDLE_MINUTES=0`) and the pause was timed by a small script: 1,034 ms, then 170 and 136 |
| Claude Code 2.1.358 | connected, found, bill, order after the yes, tracked, cancelled |

**Connections that fall silent** (point 81) came more often than before. It is not our code: our `robots.txt` was hit too (1 of 487 calls), `/mcp` lost none of 405 in the same 100 seconds, and the server log shows no fault. Three outside hosts lost none in 1,547 calls. Of three streams of one order, one fell silent after 16 s and the other two ran to the end. Line or edge of Vercel is still open.

**Three "timed out after 30 seconds"** stand in the server log for `/mcp`, at the minute of the three later messages of Claude Code. Probably its `subscriptions/listen`, an open request that the 30 seconds of the route end. No call of a tool was hit.

## Round 71, part 1 (lead-71, 26 December, evening)

Text, look and preparation for the public repository. Nothing in `src/agent`, the tools, the API or the database changed. Not pushed.

| Letter | What | Commit |
|---|---|---|
| A | `/safety`, `/docs/food-rules` and `llms.txt` say what each diet allows; web chat "tried by us"; Inspector and Gemini CLI commands read the token with `read -rs`; three sentences about the repository | 7377030, 427042c |
| B | Order status table fits at 390 and 320; both client tables of `/assistants` are blocks on a phone; `color-scheme: dark` for site and app, light for the bill | 427042c, 5102eec |
| C | Links, names, addresses and history checked; commands for the switch in `docs/release-steps.md` | 5f292d0 |

Checks on the build of 5102eec, the test change of d8a9b8e on top: unit 2,229 passed and 16 expected failures, lint and typecheck clean, 135 packages, UI 145 passed and 3 skipped, site 17 of 17.

- The site suite failed once in "docs search": Ctrl+K was pressed before the new page listened, the fault that 063a081 repaired for "/". Side by side under load the old test lost 1 of 20, the new one 0 of 20.
- Trying the Gemini CLI command found that it stops in the home folder without `--scope user`. With it, version 0.74.1 connected to a local build. No order was made with it, so its status stays "not tried yet".
- Not run in this part: voice, review, hidden and black-box suites, zsh, a real phone.
