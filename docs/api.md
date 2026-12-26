# The API

What the web app and other assistants talk to. The types in [src/contract](../src/contract) are the truth, and the site shows the arguments and an example for each tool under [Docs](https://twiggy-genie-abhiram.vercel.app/docs).

## Tools for assistants

`POST /mcp`, Streamable HTTP, with `Authorization: Bearer <key>`. How to get a key: [README](../README.md#connect-another-assistant).

| Tool | Arguments (`?` optional) | Result |
| --- | --- | --- |
| `search_restaurants` | see `searchInputSchema` in [search.ts](../src/contract/search.ts) | restaurants with dishes, and how many dishes each rule left |
| `get_menu` | `restaurant_id` | the menu, each dish with `allowed` and `why` |
| `add_to_cart` | `dish_id quantity? replace_cart? exclude_allergens? diet?` | the cart |
| `update_cart_item` | `dish_id quantity` | the cart |
| `view_cart` | none | the cart |
| `preview_order` | `max_total? max_eta_minutes? exclude_allergens? diet?` | the bill and a `confirmation_id` |
| `place_order` | `confirmation_id` | the order |
| `track_order` | `order_id?` | the order with its status |
| `cancel_order` | `order_id?` | the order |

A success is `structuredContent = { ok: true, ... }`. A refusal has `isError: true` and `{ ok: false, refusal: { code, message } }`. `content[0].text` is the same object as JSON.

Other names for an argument are understood when the meaning is clear, such as `qty` or `dishId`. An unknown argument that looks like a limit or a food rule is refused, because dropping it in silence could order the wrong food. Any other unknown argument is ignored and named in `ignored_arguments`.

`exclude_allergens` and `diet` add to the profile and can only make it stricter. `add_to_cart` and `preview_order` keep them with the cart until the order is placed or the last dish is gone. A new rule ends the open bill.

## Refusal codes

| Code | When | HTTP status in the JSON API |
|---|---|---|
| `INVALID_INPUT` | wrong or unknown arguments, more than 20 of one dish | 400 |
| `UNAUTHENTICATED` | no valid login or token | 401 |
| `PROFILE_MISSING` | signed up, but city and diet not set yet | 409 |
| `RATE_LIMITED` | too many test tokens from one address, or too many voice sessions | 429 |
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

The log of the server has one line for each fault of ours, with the same request id. It names the route, the class and the code, never the text of the error (`src/server/fault.ts`).

## JSON routes of the web app

Login by the session cookie or a bearer key. Unknown fields are refused with `INVALID_INPUT`. Only `/api/eval/token` lets harmless ones pass, because others call it.

| Route | What it does |
| --- | --- |
| `/api/auth/*` | Better Auth: sign up, log in, log out, new password |
| `GET, PUT /api/profile` · `GET, PUT /api/language` | Food rules, city, budget, address · language of the answers |
| `GET, POST, DELETE /api/tokens` · `DELETE /api/tokens/{id}` | List keys, make one (shown once), end all or one |
| `POST /api/eval/token` | A new test user from `{ diet, allergens, city, budget }`, answers `{ token }`. No login |
| `GET /api/restaurants` · `GET /api/restaurants/{id}/menu` | Search and menu, as the tools |
| `GET, POST, PATCH /api/cart` | Cart, as the tools |
| `POST /api/orders/preview` · `GET, POST /api/orders` | The bill · the last 50 orders, or place one |
| `GET /api/orders/{id}` · `POST /api/orders/{id}/cancel` | One order · cancel it before the kitchen starts, in the first 90 seconds |
| `GET /api/orders/{id}/stream` | The status as server-sent events, first at once and then at each change |
| `GET /api/orders/{id}/track` | Where the simulated ride starts and ends, and its times. For the owner of the order |
| `GET /api/orders/{id}/bill` | The bill by person, for a group order |
| `POST /api/chat` | One message to Genie, `{ id, message, receipt_id? }`. The answer is the UI message stream of the AI SDK |
| `GET /api/chips` · `GET /api/suggestions` · `GET /api/choices` | Wishes that find a dish · the usual and what fits the hour · cities, cuisines and allergens |
| `/api/group/*` | Open a group, join it, change the own dishes, leave. A friend has a key for this one group and nothing else |
| `/api/voice/*` | A short key for the live voice, the cleaned sentence for the browser's microphone, and the report that a bill was read |

The parts of the chat stream are typed in [chat.ts](../src/contract/chat.ts). `POST /api/chat` takes 60 messages a day from one user, and one answer has 8 steps and 45 seconds.
