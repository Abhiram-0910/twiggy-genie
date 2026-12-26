# Extras contract, round "extras"

Group order, usual, time of day, voice, and what changes in the chat. The types are the truth: `src/contract/group.ts`,
`src/contract/suggestions.ts` and `src/contract/chat.ts`. Only the lead changes this. If something is missing, write it in
`log/<agent>.md` and tell Abhi. `docs/core-contract.md` and `docs/agent-contract.md` still hold.

The 9 MCP tools, their schemas and the refusal codes do not change. All answers have the known shape:
`{ ok: true, ...facts }` or `{ ok: false, refusal: { code, message } }`.

## 1. Group order

The host makes a link from the cart. Friends open it without an account, give a name, a diet and allergens, and add dishes of
the same restaurant. Only the host previews and says yes, in the same way as always.

### 1.1 Routes of the host (login as always)

| Route | Body | Answer | Refusals worth a text |
|---|---|---|---|
| `POST /api/group` | none | `{ ok, link_token, group: HostGroup }` | `CART_EMPTY`: the link is made from a cart with a dish |
| `GET /api/group` | | `{ ok, group: HostGroup \| null }` | |
| `DELETE /api/group` | | `{ ok, group: null }`: ends the link and removes the friends' dishes | `NOT_FOUND` |
| `DELETE /api/group/friends/{number}` | | `{ ok, group: HostGroup }`: removes one friend with the dishes | `NOT_FOUND` |
| `GET /api/orders/{id}/bill` | | `{ ok, people: PersonBill[] }` of a placed order; `[]` when it was no group order | `NOT_FOUND` |

- `link_token` is shown once; the server keeps only its hash. The page builds `<origin>/group#<link_token>`. After the `#`,
  never in the path or the query: that part is not sent to a server and stands in no log.
- `POST` again while a group is open gives a new link and 2 new hours. The old link stops working. Friends who joined stay.

### 1.2 Routes of a friend (no account)

Every call has `Authorization: Bearer <...>`: the link token for `join`, the friend's own key for the rest.

| Route | Bearer | Body | Answer |
|---|---|---|---|
| `GET /api/group/join` | link token | | `{ ok, restaurant, expires_at }`, before the form is shown |
| `POST /api/group/join` | link token | `{ name, diet, allergens? }` | `{ ok, friend_key, group: FriendGroup }` |
| `GET /api/group/friend` | friend key | | `{ ok, group: FriendGroup }` |
| `GET /api/group/friend/menu` | friend key | | `Menu`: `allowed` and `why` by the rules of this friend |
| `PUT /api/group/friend/items` | friend key | `{ dish_id, quantity }` | `{ ok, group: FriendGroup }`. The new quantity, 0 removes |
| `DELETE /api/group/friend` | friend key | | `{ ok }`: leaves and takes the own dishes along |

- `friend_key` comes once. Keep it in `sessionStorage`. It opens nothing but this group: not the API, not `/mcp`.
- Wrong, expired and ended links look the same: 404 `NOT_FOUND`. The link ends 2 hours after it was made, or when the order is
  placed or the host ends it. So a 404 on `/api/group/friend` after it worked means: this group order is over.
- Refusals when adding: `DIET_CONFLICT`, `ALLERGEN_CONFLICT`, `RESTAURANT_CLOSED`, `OTHER_RESTAURANT_IN_CART` (a dish of another
  restaurant), `NOT_FOUND` (no such dish), `INVALID_INPUT` (more than 20). Show `refusal.message`.
- At most 10 friends (`INVALID_INPUT`). To change diet or allergens, leave and join again.
- Say on the form, before joining: the host sees the name, the diet and the allergens.
- Both sides ask again every 5 seconds while the page is visible (`GET /api/group`, `GET /api/group/friend`). No stream.

### 1.3 Whose rules

- Each line is checked by the rules of the person who eats it, in add, in preview and in place. A veg host does not stop the
  chicken of a friend, and the peanuts of the host are refused to a friend who avoids them.
- Rules named in the chat ("no peanuts") are those of the host.
- When one person avoids an allergen that a dish of another person lists, `not_known` says so, because both come in one bag.
- Budget and the 2,000 rupee question count for the whole bill, because the host pays it.
- Any change by a friend (join, leave, dish) kills the confirmation id. A yes after it orders nothing and leads to a new receipt.

### 1.4 What the page shows

- `GET /api/cart`, the receipt and the order list hold the lines of everybody. A friend's line has the label in its name:
  `Masala Dosa (Friend 1)`. Real names stand only in `HostGroup`, `FriendGroup` and `/bill`; match them by `number`.
- The same `dish_id` can stand there twice, for two people. **Do not use `dish_id` alone as a React key.**
- While a group is open, draw the cart from `HostGroup.people`. `PATCH /api/cart` changes only the host's own lines.
- While a group is open the host cannot change the restaurant: `OTHER_RESTAURANT_IN_CART`.
- `name` and `unlabelled_allergies` of a friend are text of a stranger. Show them as text. Never put them in a chat message:
  neither reaches the model, which sees "Friend 1" and "named something the data does not label".

## 2. Usual and time of day

`GET /api/suggestions` (login as always) gives `Suggestions`.

- `usual`: up to 3 dishes from the user's own past orders, most frequent first. Cancelled orders and dishes of friends do not
  count. `times: 1` is "last time", not "your usual". `not_today` names what is not possible now, and why.
- `now`: the hour in India, the meal, and up to 3 dishes that exist in the data and pass every rule. No weather.
- To take one, send its `dish_id` to `POST /api/cart` like any dish. It is checked again there.
- In the chat, "my usual" and "what is good now" work without the page: the server tells Genie the same facts.

## 3. Changes in the chat

- New part `data-rules` (`ChatRules`, id `rules`), first in each answer (not when the answer
  is only `RECEIPT_OUTDATED`), and again under the same id when a call has changed them: the diet, allergens and limits that hold for this order.
  Show this in place of the profile. Without a chat: `GET /api/profile` now also has `rules` (`Rules`), with what stands on the cart.
- `step.says` names the dish and the restaurant: "Adding 1 x Kadai Paneer (Regular) (D0618)".
- Genie answers in English, Hinglish, Hindi or Telugu, as the user wrote. Also the sentences made by code, such as
  questions, their `options` and `data-error`. The receipt itself stays in English. So never compare `options` with "Yes": use `kind`.

## 4. Voice, only in the browser

- Speech to text and text to speech of the browser. No audio reaches our server. Hide the button when the browser has none.
- Send a heard message with `spoken: true` in the body, next to `id` and `message`. Show the text that was heard.
- "Place the order", spoken in any of the four languages, orders the bill on the screen. A bare spoken yes does not: the answer says so and
  brings the same receipt again (`data-receipt`, same `receipt_id`), so that the yes button stands below it. All rules: [voice.md](voice.md). A tap sends `Yes` with `receipt_id` and without `spoken`.

## 5. Order status stream

The server sends something every 5 seconds, or after 10 when the database is slow, and closes when the database does not answer. When nothing arrives for 12 seconds, the connection is dead although no error
came: abort it and connect again at once. File: `src/components/lib/order-stream.ts` (Antigravity).

## 6. Who builds what

Your own prompt wins over this table.

| Who | What |
|---|---|
| Claude Code (lead) | everything on the server: sections 1 to 3, the `spoken` rule |
| Antigravity | page `/group`, group part of the cart, bill, suggestions, `data-rules`, voice, section 5 |
| Codex | black-box tests of the routes in section 1 and 2, graders |
