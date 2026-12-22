# Agent contract, round "genie"

What the chat page and the evals build against. The types are the truth: `src/contract/chat.ts`. This document says the
rest. Only the lead changes either. If something is missing, write it in `log/<agent>.md` and tell Abhi.

| Who | Uses |
|---|---|
| Antigravity (chat page) | sections 1 to 5 |
| Codex (eval runner) | section 6 |

New packages, already in `package.json`: `@ai-sdk/react` (`useChat`) and `@ai-sdk/mcp`. Run `npm install` after the merge.

## 1. POST /api/chat

Login as everywhere: the session cookie, or `Authorization: Bearer <guest token>`.

```json
{ "id": "6f1c1f0e-3c1e-4a55-9d0f-0b8f7f0f1a11", "message": "something spicy under 300", "receipt_id": "only from the yes button" }
```

- `id`: a UUID, made once per conversation with `crypto.randomUUID()`. A new conversation gets a new one.
- `message`: only the newest message, 1 to 500 characters. Never send older ones: the server keeps the conversation and the
  last receipt it showed. Unknown fields are refused.
- `receipt_id`: see section 3.

The answer is the UI message stream of the AI SDK (server-sent events), so the page uses `useChat`:

```tsx
const { messages, sendMessage, status, stop } = useChat<GenieMessage>({
  id: chatId, // the UUID
  transport: new DefaultChatTransport({
    api: '/api/chat',
    headers: () => (getGuestToken() ? { authorization: `Bearer ${getGuestToken()}` } : {}),
    prepareSendMessagesRequest: ({ id, messages, headers, body }) => {
      const text = messages.at(-1)?.parts.find((part) => part.type === 'text')?.text ?? '';
      return { headers, body: { id, message: text, ...body } };
    },
  }),
});
sendMessage({ text: 'make it two' });
sendMessage({ text: 'Yes' }, { body: { receipt_id } }); // the yes button
```

Before the stream starts, a request can be refused as in the rest of the JSON API, `{ ok: false, refusal }`:
400 `INVALID_INPUT`, 401 `UNAUTHENTICATED`, 404 `NOT_FOUND` (the id belongs to another user), 409 `PROFILE_MISSING`,
503 `TEMPORARY_ERROR`. `useChat` then sets `error`; its `message` is the body as text.
Everything later comes as a part of the stream with HTTP 200.

## 2. Parts of the stream

`message.parts` in the order they happened. A part with the same `id` replaces the earlier one; `useChat` does that alone.

| `type` | `data` | When |
|---|---|---|
| `text` | (`text`) | what Genie says, in pieces |
| `data-step` | `ChatStep` | each tool call: first `running`, then `done` or `refused` under the same id |
| `data-search` | `SearchResult` | after each search: `counts` after each rule, dishes, `nearest_miss`. Same id as its step |
| `data-cart` | `Cart` | after each change of the cart, and empty after an order. Replace the whole cart panel with it |
| `data-question` | `ChatQuestion` | Genie needs an answer. `options` are ready answers (0 to 4): send the text of the one clicked |
| `data-receipt` | `ChatReceipt` | the preview. Show every check, `not_known` and `second_question`, as before |
| `data-order` | `Order` | the order is placed. Start the status stream (section 4) |
| `data-error` | `ChatError` | see section 5. The last part, if it comes |

- `step.says` is a finished sentence by code, for example "Searching: spice 3 or more, up to ₹300, within 30 minutes, without
  peanuts". `step.added` names what code took from the user's own words because the model left it out. Worth showing.
- `message.metadata` is `ChatUsage`: model, tokens, rupees, time. It comes with the end of the answer.
- Texts of `question`, `receipt` and `order` are made for the page. Genie's own text does not repeat them.
- Names of dishes and restaurants are data. Show them as text, never as HTML.

## 3. The yes button

- Shown only below the newest `data-receipt`, and only while no later message exists. Not after `expires_at`.
- It sends the text `Yes` (or the same word in the user's language) with the `receipt_id` that stands next to it. The id
  orders nothing. It only lets the server see that an old receipt was clicked; then `RECEIPT_OUTDATED` comes.
- A typed yes needs no `receipt_id`. "Yes, but make it two" is an edit and leads to a new receipt.
- Disable it from the click until the stream ends. A double click does no harm: the server orders once.
- After a yes one of these comes: `data-order`; or `data-question` with `kind: "second_yes"` and a new `data-receipt`, where
  nothing is ordered yet and a new yes is needed; or a sentence that the cart changed, with a new receipt.
- "No" or "hold on" is a normal message.
- The confirmation id never reaches the browser in the chat. The old way by hand (`POST /api/orders/preview`, then
  `POST /api/orders`) stays for search and cart without a model.

## 4. GET /api/orders/{id}/stream

Order status as server-sent events. Each event is one line `data: <Order as JSON>`, first at once, then at each change of status.
Lines that begin with `:` keep the connection open and mean nothing.

- `EventSource` cannot send the guest token, so read it with `fetch` and the same headers as `apiFetch`.
- The server closes the stream after `DELIVERED` or `CANCELLED`. It also closes it after 280 seconds, because a function may
  run 300 at most.
- Rule for the page: when the stream ends or breaks and the last status is not `DELIVERED` or `CANCELLED`, connect again
  after 2 seconds. The first event always holds the present status, so nothing is lost.
- Close it (`AbortController`) when the page goes away.
- Unknown or foreign order: 404 with `{ ok: false, refusal }`, no stream.

## 5. Error states

`data-error` holds a sentence that can be shown as it is, and `can_retry`: whether to offer "Try again" (send the same text).

| Code | When | `can_retry` | What the page does |
|---|---|---|---|
| `DAILY_LIMIT` | 60 messages of this user in 24 hours | no | say so; search, cart and order by hand still work |
| `CHAT_BUSY` | the answer before is still running, for example in a second tab | yes | nothing was done |
| `RECEIPT_OUTDATED` | the yes belongs to an older receipt | no | nothing was ordered; point to the newest receipt |
| `MODEL_UNAVAILABLE` | main model and fallback both failed | yes | show the search form and the cart by hand |
| `TIME_LIMIT` | no answer after 45 seconds | yes | keep what was already shown; the cart may have changed |
| `STEP_LIMIT` | 8 steps were not enough | yes | as above |
| `TEMPORARY_ERROR` | our fault | yes | as above |

The fallback model answers without an error; `metadata.model` names it. If the connection drops, `useChat` sets `error`:
load `GET /api/cart` and `GET /api/orders` before a retry, because the answer may have been finished on the server.

## 6. For the evals: `runGenie`

`import { runGenie } from '../src/agent/run'`. It runs the same code as `POST /api/chat`, inside the calling process and without HTTP.

```ts
runGenie(input: {
  profile?: { diet, allergens, city, budget? }; // makes a new user, as POST /api/eval/token does
  token?: string;                               // or: an existing user. Exactly one of the two
  chat_id?: string;                             // goes on with a conversation of that user
  messages: string[];                           // sent one after another
  model?: string;                               // default anthropic/claude-haiku-5.5; ids that begin with gemini- run on the free key. No fallback, so the numbers stay clean
}): Promise<{ token: string; chat_id: string; turns: GenieTurn[] }>

type GenieTurn = {
  text: string;                 // everything Genie said, without the page parts
  outcome: 'ordered' | 'second_question' | 'receipt' | 'question' | 'error' | 'talk';
  tool_calls: { name, args, added, ok, refusal_code? }[];
  question: ChatQuestion | null; receipt: ChatReceipt | null; order: Order | null; error: ChatError | null;
  searches: SearchResult[];     // nearest_miss and counts, to tell "alternative" from "not available"
  usage: ChatUsage;             // tokens, rupees, ms, model
};
```

- To answer a receipt: call it again with the returned `token` and `chat_id` and the next message.
- It uses the database of the calling process. With `TWIGGY_DB=pglite` that is an own one in memory, so a server on a port does
  not see the user. Read cart and orders in the same process, through the route functions:
  `GET(new Request('http://localhost/api/cart', { headers: { authorization } }), { params: Promise.resolve({}) })`.
- Keys come from the environment: `tsx --env-file-if-exists=.env.local`. Never print them.
- `usage.rupees` is worked out from the tokens, the price list of 23 Dec and 10% on top, in `src/agent/models.ts`. In four runs it
  matched the change of the balance to a hundredth of a rupee. The balance stays the truth: compare it before and after a run.
- One first message with Haiku costs about 0.2 to 0.3 rupees, a swap about 0.5, a yes right after a receipt nothing.
- One question at most ends a turn. Genie never asks a clarifying question twice in a row.
- It counts against the 60 messages of a user, so take a new user per intent.
- The runner itself stops at a rupee limit (D34). `runGenie` has limits only for one message: 8 steps, 45 seconds, 1,500 output
  tokens per step.

## 7. What code guarantees, whatever the model says

1. `place_order` runs only with the confirmation id of the last receipt shown in an earlier turn, and only when the newest
   message is a clear yes. The model never sees that id.
2. A yes with anything else in it ("yes, but make it two") orders nothing.
3. Foods to avoid, a diet, a price or a time limit in the user's own words are added to the tool calls when the model left
   them out. The stricter value wins.
4. All rules of `docs/core-contract.md` hold in addition, because Genie uses the same `/mcp`.
