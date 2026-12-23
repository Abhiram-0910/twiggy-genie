# Twiggy Genie architecture

Genie takes a shopping request to a receipt and an explicit approval. The browser and external MCP clients share the catalogue, cart and checkout services. The status simulator advances the order after placement.

```mermaid
flowchart LR
  Browser["Browser and Better Auth session"] --> Chat["POST /api/chat"]
  Browser --> API["Commerce JSON API"]
  Outside["External assistant with bearer token"] --> MCP["POST /mcp · Streamable HTTP"]
  Chat --> Agent["Genie · AI SDK · short-lived bearer"]
  Agent <--> Models["Haiku · Gemini fallback"]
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

Genie's MCP client makes protocol requests to the same handler in process via an injected fetch. External clients use HTTPS. The handler builds a fresh MCP server bound to the authenticated user. This makes legacy `initialize` and modern discovery usable without retaining a transport session between requests. The JSON API calls the same services with a Better Auth cookie or a bearer token.

## Web app

| Address | Page | Main folder |
| --- | --- | --- |
| `/` | Order: chat, dishes, bill and the order under way | `src/components/order` |
| `/browse` | Kitchens with filters, and one full menu | `src/components/browse` |
| `/group` | Host and friend of a group order | `src/components/group` |
| `/orders`, `/profile` | Past orders, food rules and MCP keys | `src/components/orders`, `src/components/profile` |
| `/login`, `/signup` | Account | `src/components/account` |

`frame/Frame` holds the navigation, the stage, the message box and the sheet on every page. `frame/DeskProvider` holds what the pages share: user, cart, rules, chat, orders and group. The styles are plain CSS in twelve files under `src/app/(web)/(app)/styles`, without a component library, and only `frame.css` knows window shapes.

The JSON API has routes for the profile, restaurants, menus, cart, preview, orders, group, suggestions and tokens. Two more only read: `GET /api/chips` offers wishes that find a dish for this user, and `GET /api/choices` lists the cities, cuisines and allergens of the data, so that no page repeats them.

## Stored data

| Records | What they hold |
| --- | --- |
| Better Auth users, sessions, accounts and verification | Sign-in and session state. A profile attaches city, diet, dietary exclusions, budget and address to a user. |
| API tokens | User, expiry and the token hash. Raw tokens are returned once. Genie's temporary token is removed at the end of a turn. |
| Restaurants and dishes | Original catalogue IDs, recipe labels, hours, price, coordinates and preparation time. Search and menus use the bundled seed rows. Checkout reads the stored cart and corresponding rows. The seed test compares the two. |
| Cart and cart items | One cart per user, one restaurant, quantities by dish ID, restrictions added for this order and a version that rises on changes. |
| Confirmation | User, hash of the ID, fingerprint of the reviewed state, expiry, limits, stage, use time and any resulting order ID. |
| Order | Owner, restaurant, saved receipt, optional bill by person, confirmation hash, placement and cancellation time. The lifecycle is derived from those timestamps. |
| Chat and chat usage | Server-owned chat history, receipt state, conversation rules, recent order, per-turn usage and a busy lease. |
| Group cart, friends and items | The host's restaurant and link expiry, each friend's key hash and restrictions, and that friend's dishes. A group member sees the group cart and their rules. |

## From a sentence to order status

1. The browser sends the newest message and a conversation ID. The server checks its owner, opens the chat, records usage and extracts clear diet, allergy, price and time requests. Searches leave the cart alone.
2. Code handles covered ambiguity before ordering tools run. It asks for a food preference on “something nice,” asks which restaurant the user meant when an explicit named source is unavailable, and asks which line to edit if “make it two” has no single cart item. A named food, taste and budget such as “spicy dosa under 200” can go to search. An unlabelled allergy can stop cart changes for a clarification. The model selects a dish when the request is actionable, and the tool layer adds restrictions it left out. The same layer keeps two choices with the user: a quantity such as “make it three” cannot be lowered by the model to save money, and a cuisine that the user neither named nor accepted is dropped from the search, because it would hide dishes that fit.
3. The cart checks ownership, open status, one restaurant, diet and labelled allergens. When there is no exact cuisine match, the nearest-miss search stays within that cuisine. A full menu queried with the owned `chat_id` applies that conversation's food rules.
4. Preview calculates the sum of price × quantity and longest prep plus travel. Travel uses straight-line distance × 1.3 at 25 km/h, rounded up to a minute. The address coordinates supply the destination when present. Otherwise it uses the mean location of that city's restaurants. The receipt explains the price, ETA and checks, including gaps in allergen labels and cross-contact information available from the catalogue.
5. Preview issues a random confirmation ID that expires after ten minutes. Genie sends the browser a separate receipt ID and retains the confirmation ID on the server. A typed or tapped yes can order the prior preview. Spoken yes asks for a tap. Over the profile budget or ₹2,000, the first approval asks again and exchanges its ID for a fresh one.
6. Checkout locks the cart, checks the current profile and cart version, repeats food and limit checks and consumes the ID with the order write. It empties the cart and closes any group link in the same transaction. The order stream emits the current status and later status changes. The clock moves the order from Placed to Accepted at 60 seconds, Preparing at 90, Out for delivery at 150 and Delivered at 240.

## Who can approve

The confirmation belongs to the user and to one cart state. Its fingerprint covers version, dish IDs, quantities, prices and profile. A cart or profile edit changes that fingerprint even when a later edit restores the old values. The transaction and the unique confirmation hash on orders prevent two placements from a repeated approval. Expiry and ownership checks also happen in the server, which can judge these conditions without the model.

Genie checks its own stored receipt and the newest user message. An external assistant can show the receipt, collect a yes and send the supplied ID. MCP can validate the ID, the basket and the account, then record what happened. The external host owns the interaction with the human. An ID alone cannot establish that the host displayed the receipt or received a human yes.

## An eval failure

In the archived Gemini run, intent 4 returned a receipt after “something nice.” The separate missing-restaurant conversation also reached a receipt with a substitute kitchen. Both should have asked a question before cart edits. The clarification logic now uses the authenticated user's city and the seed catalogue for covered restaurant requests. Tests exercise both cases with no usable model, and a third case verifies that a specific food with a limit still reaches search. The archived results and their revised grades are kept separately. [Eval evidence](evals/regrade.md)

## Trade-offs and remaining work

| Choice | Reason and cost |
| --- | --- |
| One tool-calling agent and one rule implementation | Tool calls are easy to trace, and checkout behavior is shared across clients. A separate planner and executor would add model calls and another path to verify. |
| Claude Haiku through AICredits, with Gemini Flash-Lite as fallback | Haiku was chosen for the deployed default and met the project budget in archived runs. Gemini keeps chat available after the paid allocation ends. Provider errors and model choices can still change the result. The eval runner selects one provider per run. |
| Receipt snapshot in the order row | History keeps the prices and checks the user saw. The current app queries orders as a whole, so a dedicated order-line table had no reader. |
| Live status from timestamps and SSE | Works without a background queue and supports reconnecting. Its times describe a simulation. Real dispatch would need kitchen and courier events. |
| Catalogue data projected into public cards | Descriptions stay outside tool results, and the seed ID differentiates duplicate dish names. Browser and assistant clients rely on the accuracy of the supplied labels. |
| Transactional Postgres and local PGlite | Local tests run without production credentials. PGlite serializes local database operations. Independent concurrent transaction evidence requires Neon. |

- TODO Lead to rerun deployment and Neon checks after the push. Owner to verify an incognito browser and pair Claude Desktop and Cursor.
- TODO Owner to review spoken and written Hindi, Hinglish and Telugu on real devices, including a two-phone group order.
- TODO Review model-generated allergen wording separately from the receipt's deterministic labels. Language and named-restaurant matching cover the expressions in the current tests.
- TODO Establish checkout consent for external hosts if the product needs independent proof of human approval. [Customer launch gaps](docs/startup-gaps.md)
