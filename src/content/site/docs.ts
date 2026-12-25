import {
  ALLERGENS,
  CHAT_ERROR_CODES,
  CITIES,
  CUISINES,
  DIETS,
  MAX_MESSAGE_CHARS,
  publishedTools,
  REFUSAL_CODES,
  type ToolField,
  type ToolName,
} from '@/contract';
import {
  ASK_AGAIN_ABOVE,
  CHAT_MESSAGES_PER_DAY,
  CONFIRMATION_MINUTES,
  DEFAULT_SEARCH_RESTAURANTS,
  DISHES_PER_RESTAURANT,
  GROUP_HOURS,
  MAX_FRIENDS,
  MAX_PROFILE_BUDGET,
  MAX_QUANTITY,
  MAX_SEARCH_RESTAURANTS,
  MILD_MAXIMUM,
  ORDER_HISTORY_LIMIT,
  SPICY_MINIMUM,
  STATUS_SECONDS,
  TEST_TOKEN_LIFETIME_END,
  TEST_TOKEN_WINDOW_MINUTES,
  TEST_TOKENS_PER_WINDOW,
  TRAVEL_DISTANCE_MULTIPLIER,
  TRAVEL_SPEED_KMH,
} from '@/contract/policy';
import { loadEvalRuns } from './evals';
import { TOOL_EXAMPLES } from './tool-examples';

export type DocBlock =
  | { type: 'p'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'code'; label?: string; code: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'links'; items: { href: string; label: string; note?: string }[] };

export type DocSection = {
  id: string;
  heading: string;
  blocks: DocBlock[];
};

export type DocPage = {
  slug: string;
  href: string;
  group: 'Getting started' | 'Tools' | 'Rules and flow' | 'Reference';
  title: string;
  description: string;
  sections: DocSection[];
};

export type DocNavEntry = {
  slug: string;
  href: string;
  group: DocPage['group'];
  title: string;
  headings: { id: string; heading: string }[];
};

function describeSchema(schema: Record<string, unknown>): string {
  const parts: string[] = [];
  if (Array.isArray(schema.enum)) parts.push(`enum: ${(schema.enum as string[]).join(', ')}`);
  else if (typeof schema.const !== 'undefined') parts.push(`literal: ${String(schema.const)}`);
  else if (schema.type === 'array' && schema.items && typeof schema.items === 'object') {
    const item = schema.items as Record<string, unknown>;
    parts.push(`array<${typeof item.type === 'string' ? item.type : 'object'}>`);
  } else if (typeof schema.type === 'string') {
    parts.push(schema.type);
  }
  if (typeof schema.minimum === 'number') parts.push(`min ${schema.minimum}`);
  if (typeof schema.maximum === 'number') parts.push(`max ${schema.maximum}`);
  if (typeof schema.exclusiveMinimum === 'number') parts.push(`> ${schema.exclusiveMinimum}`);
  if (typeof schema.minLength === 'number') parts.push(`minLen ${schema.minLength}`);
  if (typeof schema.maxLength === 'number') parts.push(`maxLen ${schema.maxLength}`);
  if (typeof schema.default !== 'undefined') parts.push(`default ${JSON.stringify(schema.default)}`);
  return parts.join(' · ') || 'object';
}

function fieldRows(fields: ToolField[]): string[][] {
  return fields.map((f) => [
    f.name,
    f.required ? 'yes' : 'optional',
    describeSchema(f.schema as Record<string, unknown>),
    typeof (f.schema as Record<string, unknown>).description === 'string'
      ? String((f.schema as Record<string, unknown>).description)
      : '—',
  ]);
}

function buildToolDocs(): DocPage[] {
  const tools = publishedTools();
  const overview: DocPage = {
    slug: 'tools',
    href: '/docs/tools',
    group: 'Tools',
    title: 'MCP tools overview',
    description: `All ${tools.length} tools published on POST /mcp, generated directly from src/contract/tools.ts.`,
    sections: [
      {
        id: 'contract',
        heading: 'The contract',
        blocks: [
          {
            type: 'p',
            text: `Twiggy publishes ${tools.length} tools on /mcp. Both web chat (Genie) and external MCP assistants call this exact list. Input schemas validate types and ranges; argument aliases such as dishId or qty are normalised before validation, and unknown arguments that look like food rules or limits fail with INVALID_INPUT.`,
          },
          {
            type: 'table',
            headers: ['Tool', 'Read-only', 'Purpose'],
            rows: tools.map((t) => [
              t.name,
              t.name === 'search_restaurants' || t.name === 'get_menu' || t.name === 'view_cart' || t.name === 'track_order' ? 'yes' : 'no',
              t.description,
            ]),
          },
        ],
      },
      {
        id: 'tool-pages',
        heading: 'Individual tool pages',
        blocks: [
          {
            type: 'links',
            items: tools.map((t) => ({
              href: `/docs/tools/${t.name}`,
              label: t.name,
              note: t.title,
            })),
          },
        ],
      },
    ],
  };

  const perTool: DocPage[] = tools.map((tool) => {
    const example = TOOL_EXAMPLES[tool.name as ToolName];
    const readOnly = tool.name === 'search_restaurants' || tool.name === 'get_menu' || tool.name === 'view_cart' || tool.name === 'track_order';
    return {
      slug: `tools/${tool.name}`,
      href: `/docs/tools/${tool.name}`,
      group: 'Tools',
      title: tool.name,
      description: tool.description,
      sections: [
        {
          id: 'overview',
          heading: 'Overview',
          blocks: [
            { type: 'p', text: tool.description },
            {
              type: 'ul',
              items: [
                `Title: ${tool.title}`,
                `Mode: ${readOnly ? 'readOnlyHint: true' : 'readOnlyHint: false (mutates cart or order state)'}`,
                'openWorldHint: false (bounded to Twiggy contest catalogue and your user state)',
              ],
            },
          ],
        },
        {
          id: 'input',
          heading: 'Input arguments',
          blocks: tool.input.length
            ? [{ type: 'table', headers: ['Field', 'Required', 'Type and constraints', 'Notes'], rows: fieldRows(tool.input) }]
            : [{ type: 'p', text: 'This tool takes no input arguments ({}).' }],
        },
        {
          id: 'output',
          heading: 'Output fields',
          blocks: [
            {
              type: 'p',
              text: 'Returned in structuredContent and JSON text content[0].text. On a rule refusal, isError is true and ok is false with a refusal object.',
            },
            { type: 'table', headers: ['Field', 'Required', 'Type and constraints', 'Notes'], rows: fieldRows(tool.output) },
          ],
        },
        {
          id: 'example',
          heading: 'Real example',
          blocks: [
            ...(example.note ? [{ type: 'p' as const, text: example.note }] : []),
            { type: 'code', label: 'Input JSON', code: JSON.stringify(example.input, null, 2) },
            { type: 'code', label: 'Output JSON', code: JSON.stringify(example.output, null, 2) },
          ],
        },
      ],
    };
  });

  return [overview, ...perTool];
}

const REFUSAL_NOTES: Record<(typeof REFUSAL_CODES)[number], [string, string]> = {
  INVALID_INPUT: ['400', 'Malformed JSON, out-of-range values, quantity above 20, or an unknown argument that looks like a rule or limit.'],
  UNAUTHENTICATED: ['401', 'Missing, unknown, revoked, or expired bearer token or session cookie.'],
  PROFILE_MISSING: ['409', 'Signed up without saving city, diet, and allergens first.'],
  RATE_LIMITED: ['429', `Too many test tokens from one IP (${TEST_TOKENS_PER_WINDOW} per ${TEST_TOKEN_WINDOW_MINUTES} min) or too many failed sign-ins.`],
  NOT_FOUND: ['404', 'Unknown restaurant, dish, order, or group token, or an item belonging to another user.'],
  DIET_CONFLICT: ['409', 'Dish breaks the user diet or a stricter diet named in the conversation.'],
  ALLERGEN_CONFLICT: ['409', 'Dish lists an allergen blocked by profile or conversation rules.'],
  RESTAURANT_CLOSED: ['409', 'Restaurant has is_open: false and accepts no orders.'],
  OUT_OF_AREA: ['409', 'Restaurant city differs from the user profile city.'],
  OTHER_RESTAURANT_IN_CART: ['409', 'Cart holds dishes from another kitchen and replace_cart is false, or a group order locks the kitchen.'],
  CART_EMPTY: ['409', 'Cannot preview an empty cart or start a group link without a dish.'],
  OVER_LIMIT: ['409', 'Order total exceeds max_total or a dish price exceeds the per-dish cap.'],
  TOO_SLOW: ['409', 'Calculated delivery ETA exceeds max_eta_minutes.'],
  SECOND_CONFIRMATION_NEEDED: ['409', `Total exceeds profile budget or ₹${ASK_AGAIN_ABOVE.toLocaleString('en-IN')}. Returns a stage-2 confirmation_id.`],
  CONFIRMATION_INVALID: ['409', 'Confirmation id does not match any stored confirmation for this user.'],
  CONFIRMATION_EXPIRED: ['409', `Confirmation id is older than ${CONFIRMATION_MINUTES} minutes.`],
  CONFIRMATION_USED: ['409', 'Confirmation id was already used; includes existing order_id if it placed an order.'],
  CART_CHANGED: ['409', 'Cart items, quantities, prices, rules, or profile changed after preview_order.'],
  CANNOT_CANCEL: ['409', 'Order is already PREPARING, OUT_FOR_DELIVERY, DELIVERED, or CANCELLED.'],
  TEMPORARY_ERROR: ['503', 'Server or database error. Ends with (Request <id>) for log lookup.'],
};

const CHAT_ERROR_NOTES: Record<(typeof CHAT_ERROR_CODES)[number], [string, string]> = {
  DAILY_LIMIT: ['no', `Reached ${CHAT_MESSAGES_PER_DAY} messages in 24 hours; manual search, cart, and order still work.`],
  CHAT_BUSY: ['yes', 'A previous message in this chat is still running on the server.'],
  RECEIPT_OUTDATED: ['no', 'The tapped yes button belongs to an older receipt; nothing was ordered.'],
  MODEL_UNAVAILABLE: ['yes', 'Primary model and spare model both failed; manual ordering stays available.'],
  TIME_LIMIT: ['yes', 'Model run exceeded 45 seconds.'],
  STEP_LIMIT: ['yes', 'Model run exceeded 8 steps.'],
  TEMPORARY_ERROR: ['yes', 'Unexpected server failure; carries a request id for server logs.'],
};

export function getDocs(): DocPage[] {
  const runs = loadEvalRuns();
  const latestRun = runs[0];

  const coreBeforeTools: DocPage[] = [
    {
      slug: 'quickstart',
      href: '/docs',
      group: 'Getting started',
      title: 'Quickstart',
      description: 'Go from zero to an inspected order in under a minute using /mcp or web chat.',
      sections: [
        {
          id: 'overview',
          heading: 'What Twiggy does',
          blocks: [
            {
              type: 'p',
              text: `Twiggy serves ${CITIES.length} Indian cities (120 restaurants, 3,000 dishes) over Streamable HTTP at /mcp and a web chat at /order. Every rule that affects diet, allergens, budget, or order placement runs in TypeScript code rather than relying on a model prompt.`,
            },
            {
              type: 'ol',
              items: [
                'Create a guest bearer token via POST /api/eval/token or from the /assistants page.',
                'Point your MCP client (Claude, Cursor, VS Code, or MCP Inspector) to /mcp with Authorization: Bearer <token>.',
                'Call search_restaurants, add_to_cart, preview_order (which returns a 10-minute confirmation_id), show the bill to the user, and call place_order after a clear yes.',
              ],
            },
          ],
        },
        {
          id: 'local-run',
          heading: 'Run locally without keys',
          blocks: [
            {
              type: 'p',
              text: 'Local runs use in-memory PGlite (TWIGGY_DB=pglite) and require no external database or model key to search, browse, manage carts, group orders, or call /mcp.',
            },
            {
              type: 'code',
              label: 'Local build and start',
              code: 'npm ci\nnpm run build\nPORT=3001 npm run start -- --hostname 127.0.0.1',
            },
          ],
        },
      ],
    },
    {
      slug: 'get-a-token',
      href: '/docs/get-a-token',
      group: 'Getting started',
      title: 'Get a token',
      description: 'How guest test tokens and account API keys work, how they are hashed, and how to revoke them.',
      sections: [
        {
          id: 'guest-token',
          heading: 'Guest token (no login)',
          blocks: [
            {
              type: 'p',
              text: `POST /api/eval/token creates a fresh user with the supplied city, diet, allergens, and optional budget, then returns a single-use bearer token valid until ${TEST_TOKEN_LIFETIME_END}. Rate limited to ${TEST_TOKENS_PER_WINDOW} tokens per ${TEST_TOKEN_WINDOW_MINUTES} minutes per IP.`,
            },
            {
              type: 'code',
              label: 'curl example',
              code: 'curl -fsS http://127.0.0.1:3003/api/eval/token \\\n  -H "content-type: application/json" \\\n  -d \'{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}\'',
            },
          ],
        },
        {
          id: 'account-token',
          heading: 'Account keys and revocation',
          blocks: [
            {
              type: 'p',
              text: 'Signed-in users can call POST /api/tokens (or click "Make a key" on /profile) to create a bearer token tied to their saved profile, and DELETE /api/tokens (or "End all keys") to revoke all active keys immediately. The database stores only the SHA-256 hash of each secret.',
            },
          ],
        },
      ],
    },
    {
      slug: 'connect-a-client',
      href: '/docs/connect-a-client',
      group: 'Getting started',
      title: 'Connect a client',
      description: 'Streamable HTTP setup for Claude, Cursor, VS Code, and MCP Inspector.',
      sections: [
        {
          id: 'protocol',
          heading: 'Streamable HTTP and compatibility',
          blocks: [
            {
              type: 'p',
              text: 'The /mcp route uses @modelcontextprotocol/server with a fresh server instance per request, supporting both clients that send an initialize handshake and stateless clients that call tools directly. Missing or expired tokens return HTTP 401 with WWW-Authenticate: Bearer.',
            },
          ],
        },
        {
          id: 'clients',
          heading: 'Supported client guides',
          blocks: [
            {
              type: 'p',
              text: 'Use the interactive configurator on /assistants for copy-ready snippets and the Cursor one-click install link, or follow each client summary below:',
            },
            {
              type: 'ul',
              items: [
                'Claude (not tested by us): Customize -> Connectors -> Add custom connector -> hosted HTTPS /mcp URL + Bearer API key.',
                'Cursor (not tested by us): .cursor/mcp.json with "url" and "Authorization: Bearer ${env:TWIGGY_TOKEN}", or the deeplink on /assistants.',
                'VS Code (not tested by us): .vscode/mcp.json with "type": "http" and a password prompt input.',
                'MCP Inspector (tested locally): npx --yes @modelcontextprotocol/inspector@2.20.0 --cli "$TWIGGY_URL/mcp" --transport http --method tools/list --header "Authorization: Bearer $TWIGGY_TOKEN".',
              ],
            },
          ],
        },
      ],
    },
  ];

  const afterTools: DocPage[] = [
    {
      slug: 'order-flow',
      href: '/docs/order-flow',
      group: 'Rules and flow',
      title: 'Order flow and confirmation id',
      description: 'How confirmation fingerprints bind a user yes to one exact cart, price, and profile.',
      sections: [
        {
          id: 'steps',
          heading: 'From wish to order',
          blocks: [
            {
              type: 'ol',
              items: [
                'Search or inspect a menu. Restaurant descriptions never appear in search or menu results.',
                'Add or update items in the single-restaurant cart. Conversation food rules and price caps stack onto the cart.',
                'Call preview_order to compute the receipt, delivery ETA, 5 checks, and not_known warnings.',
                'Present the receipt and wait for a clear yes. Call place_order with the confirmation_id from preview_order.',
              ],
            },
          ],
        },
        {
          id: 'fingerprint',
          heading: 'Why yes is tied to one exact cart',
          blocks: [
            {
              type: 'p',
              text: `preview_order hashes (SHA-256) the cart version, sorted items (dish_id, quantity, unit_price), profile rules (city, diet, allergens, unlabelled allergies, budget), and coordinates into a confirmation row that expires in ${CONFIRMATION_MINUTES} minutes.`,
            },
            {
              type: 'p',
              text: 'Any cart edit, profile save, group change, or refused preview increments cart.version, invalidating all prior confirmation ids even if the change is undone later. place_order runs inside a transaction holding a lock on the cart row and enforces a unique confirmation_hash column on orders, preventing double orders under concurrent requests.',
            },
          ],
        },
      ],
    },
    {
      slug: 'food-rules',
      href: '/docs/food-rules',
      group: 'Rules and flow',
      title: 'Food rules',
      description: 'Diets, 7 labelled allergens, unlabelled allergies, and how conversation bans pile up.',
      sections: [
        {
          id: 'diets',
          heading: 'Diets',
          blocks: [
            {
              type: 'p',
              text: `Four diets are supported in order of strictness: ${DIETS.slice().reverse().join(' > ')}. When a user names a diet in chat or a tool call, only a stricter rule applies. Nothing can loosen a profile diet.`,
            },
          ],
        },
        {
          id: 'allergens',
          heading: 'Labelled and unlabelled allergens',
          blocks: [
            {
              type: 'p',
              text: `The dataset labels ${ALLERGENS.length} allergens: ${ALLERGENS.join(', ')}. Everyday words like "milk", "paneer", "cashew", "prawn", or "wheat" map to these labels; "nuts" blocks both peanut and tree_nut.`,
            },
            {
              type: 'p',
              text: 'Foods the data does not label (such as fish, sesame, mustard, onion, or garlic) are stored in unlabelled_allergies. Twiggy never claims a dish is safe for them and prints "<Food>: not labelled" in not_known. In web chat, Genie asks once before adding anything when an unlabelled allergy is named.',
            },
          ],
        },
        {
          id: 'cuisines-and-cities',
          heading: 'Cities and cuisines',
          blocks: [
            {
              type: 'ul',
              items: [
                `Cities: ${CITIES.join(', ')}`,
                `Cuisines: ${CUISINES.join(', ')}`,
              ],
            },
          ],
        },
      ],
    },
    {
      slug: 'budget-and-second-question',
      href: '/docs/budget-and-second-question',
      group: 'Rules and flow',
      title: 'Budget and the second question',
      description: 'Per-dish limits, order totals, profile budgets, and the ₹2,000 double confirmation.',
      sections: [
        {
          id: 'limits-in-chat',
          heading: 'Per-dish vs whole-order limits',
          blocks: [
            {
              type: 'p',
              text: 'A per-dish cap (such as "under ₹200 each") rejects any dish priced higher in search, add, preview, and checkout. A whole-order cap (max_total) checks the sum of items at preview_order and again at place_order.',
            },
          ],
        },
        {
          id: 'second-yes',
          heading: 'The second question',
          blocks: [
            {
              type: 'p',
              text: `If the order total exceeds the user's profile budget or ₹${ASK_AGAIN_ABOVE.toLocaleString('en-IN')}, the first place_order call places nothing. It marks the stage-1 confirmation as used, issues a fresh stage-2 confirmation_id, and returns SECOND_CONFIRMATION_NEEDED. Only confirming that stage-2 id places the order.`,
            },
          ],
        },
      ],
    },
    {
      slug: 'arrival-time',
      href: '/docs/arrival-time',
      group: 'Rules and flow',
      title: 'Arrival time',
      description: 'How delivery ETA is calculated from prep_minutes and coordinates.',
      sections: [
        {
          id: 'formula',
          heading: 'ETA formula',
          blocks: [
            {
              type: 'p',
              text: `ETA = max(prep_minutes in cart) + ceil(distance_km * ${TRAVEL_DISTANCE_MULTIPLIER} / ${TRAVEL_SPEED_KMH} * 60). Distance is the straight-line Haversine distance (Earth radius 6,371 km) from the restaurant to the delivery point.`,
            },
            {
              type: 'p',
              text: 'When the user profile has no coordinates (including guest and eval tokens), deliveryPoint uses the mean latitude and longitude of all 20 restaurants in that city and marks measured_to as "city_middle".',
            },
          ],
        },
      ],
    },
    {
      slug: 'orders-and-cancelling',
      href: '/docs/orders-and-cancelling',
      group: 'Rules and flow',
      title: 'Order status and cancelling',
      description: 'Time-driven simulator stages, cancellation rules, and live SSE streaming.',
      sections: [
        {
          id: 'lifecycle',
          heading: 'Simulated lifecycle',
          blocks: [
            {
              type: 'table',
              headers: ['Status', 'Elapsed time', 'Can cancel?'],
              rows: [
                ['PLACED', `0 to ${STATUS_SECONDS.accepted - 1} s`, 'yes'],
                ['ACCEPTED', `${STATUS_SECONDS.accepted} to ${STATUS_SECONDS.preparing - 1} s`, 'yes'],
                ['PREPARING', `${STATUS_SECONDS.preparing} to ${STATUS_SECONDS.driving - 1} s`, 'no'],
                ['OUT_FOR_DELIVERY', `${STATUS_SECONDS.driving} to ${STATUS_SECONDS.delivered - 1} s`, 'no'],
                ['DELIVERED', `${STATUS_SECONDS.delivered} s onward`, 'no'],
              ],
            },
            {
              type: 'p',
              text: 'Status is computed deterministically from placed_at and cancelled_at. GET /api/orders/{id}/stream pushes updates over SSE with 5-second heartbeats and closes after 280 seconds or on terminal state.',
            },
          ],
        },
      ],
    },
    {
      slug: 'errors',
      href: '/docs/errors',
      group: 'Reference',
      title: 'Errors',
      description: 'Every refusal code and web chat error code returned by Twiggy.',
      sections: [
        {
          id: 'refusal-codes',
          heading: 'Tool and API refusal codes',
          blocks: [
            {
              type: 'table',
              headers: ['Code', 'HTTP status', 'Meaning'],
              rows: REFUSAL_CODES.map((code) => [code, ...REFUSAL_NOTES[code]]),
            },
          ],
        },
        {
          id: 'chat-errors',
          heading: 'Web chat stream errors',
          blocks: [
            {
              type: 'table',
              headers: ['Code', 'Can retry', 'When'],
              rows: CHAT_ERROR_CODES.map((code) => [code, ...CHAT_ERROR_NOTES[code]]),
            },
          ],
        },
      ],
    },
    {
      slug: 'limits',
      href: '/docs/limits',
      group: 'Reference',
      title: 'Limits',
      description: 'Hard numeric limits read directly from src/contract/policy.ts.',
      sections: [
        {
          id: 'policy-constants',
          heading: 'Policy constants',
          blocks: [
            {
              type: 'table',
              headers: ['Rule', 'Limit'],
              rows: [
                ['Max quantity per dish', `${MAX_QUANTITY}`],
                ['Max profile budget', `₹${MAX_PROFILE_BUDGET.toLocaleString('en-IN')}`],
                ['Second confirmation threshold', `₹${ASK_AGAIN_ABOVE.toLocaleString('en-IN')}`],
                ['Confirmation id lifetime', `${CONFIRMATION_MINUTES} minutes`],
                ['Group link lifetime', `${GROUP_HOURS} hours`],
                ['Max friends per group', `${MAX_FRIENDS}`],
                ['Web chat messages per user per 24h', `${CHAT_MESSAGES_PER_DAY}`],
                ['Max chat message length', `${MAX_MESSAGE_CHARS} characters`],
                ['Search default / max restaurants', `${DEFAULT_SEARCH_RESTAURANTS} / ${MAX_SEARCH_RESTAURANTS}`],
                ['Dishes shown per restaurant in search', `${DISHES_PER_RESTAURANT}`],
                ['Spicy minimum / Mild maximum', `${SPICY_MINIMUM}+ / 0..${MILD_MAXIMUM}`],
                ['Order history returned by GET /api/orders', `${ORDER_HISTORY_LIMIT}`],
                ['Test token rate limit', `${TEST_TOKENS_PER_WINDOW} tokens / ${TEST_TOKEN_WINDOW_MINUTES} minutes per IP`],
              ],
            },
          ],
        },
      ],
    },
    {
      slug: 'group-orders',
      href: '/docs/group-orders',
      group: 'Reference',
      title: 'Group orders',
      description: 'Shared # links, per-person dietary checks, and host-only checkout.',
      sections: [
        {
          id: 'how-group-works',
          heading: 'Host and friend rules',
          blocks: [
            {
              type: 'ul',
              items: [
                `Host creates a group link from a non-empty cart via POST /api/group. The link token travels in /group#<token> and expires after ${GROUP_HOURS} hours.`,
                `Up to ${MAX_FRIENDS} friends join without an account using POST /api/group/join with their own name, diet, and allergens.`,
                'Each line is checked against the rules of the person who eats it. A veg host can invite a friend who orders chicken, and a peanut-allergic friend is blocked from peanuts even if the host eats them.',
                'If the host or any friend changes a line, the cart version increases and any open confirmation id is invalidated.',
                'Only the host previews and places the order. Friend names and unlabelled allergies stay out of AI model prompts.',
              ],
            },
          ],
        },
      ],
    },
    {
      slug: 'evals',
      href: '/docs/evals',
      group: 'Reference',
      title: 'Evals',
      description: 'End-to-end agent evaluation across 40 sample intents and 8 multi-turn conversations.',
      sections: [
        {
          id: 'suite-overview',
          heading: 'How evals run',
          blocks: [
            {
              type: 'p',
              text: latestRun
                ? `Latest stored run (${latestRun.date.slice(0, 10)}, ${latestRun.model}): ${latestRun.suites.sample.task_successes}/${latestRun.suites.sample.planned} sample intents and ${latestRun.suites.multi_turn.task_successes}/${latestRun.suites.multi_turn.planned} multi-turn conversations passed, with ${latestRun.suites.sample.constraint_violations + latestRun.suites.multi_turn.constraint_violations} constraint violations and ${latestRun.suites.sample.orders_without_yes + latestRun.suites.multi_turn.orders_without_yes} orders without yes. View all ${runs.length} raw reports on /evals.`
                : 'Eval reports live under evals/runs/ and are rendered on /evals.',
            },
            {
              type: 'code',
              label: 'Run commands',
              code: 'npm run evals -- --model anthropic/claude-haiku-5.5 --max-rupees 13 --parallel 4\nAICREDITS_API_KEY= npm run evals -- --model gemini-3.5-flash-lite --parallel 1 --message-interval-ms 25000\nnode_modules/.bin/tsx evals/regrade.ts evals/runs/*/report.json',
            },
          ],
        },
      ],
    },
    {
      slug: 'changelog',
      href: '/docs/changelog',
      group: 'Reference',
      title: 'Changelog',
      description: 'Milestones across the build window from core commerce to the public site.',
      sections: [
        {
          id: 'releases',
          heading: 'Release summary',
          blocks: [
            {
              type: 'p',
              text: 'All commits run from 22 December 2026 onward. See the dedicated /changelog page for dates, commits, and recorded changes.',
            },
            {
              type: 'links',
              items: [{ href: '/changelog', label: 'Open /changelog', note: 'Full release timeline with commit ids' }],
            },
          ],
        },
      ],
    },
  ];

  return [...coreBeforeTools, ...buildToolDocs(), ...afterTools];
}

export function getDocNav(): DocNavEntry[] {
  return getDocs().map((doc) => ({
    slug: doc.slug,
    href: doc.href,
    group: doc.group,
    title: doc.title,
    headings: doc.sections.map((s) => ({ id: s.id, heading: s.heading })),
  }));
}

export function findDoc(slugParts: string[] | undefined): {
  doc: DocPage;
  prev: DocNavEntry | null;
  next: DocNavEntry | null;
} | null {
  const docs = getDocs();
  const target = !slugParts || slugParts.length === 0 ? 'quickstart' : slugParts.join('/');
  const index = docs.findIndex((d) => d.slug === target);
  if (index < 0) return null;
  const toNav = (d: DocPage): DocNavEntry => ({
    slug: d.slug,
    href: d.href,
    group: d.group,
    title: d.title,
    headings: d.sections.map((s) => ({ id: s.id, heading: s.heading })),
  });
  return {
    doc: docs[index]!,
    prev: index > 0 ? toNav(docs[index - 1]!) : null,
    next: index + 1 < docs.length ? toNav(docs[index + 1]!) : null,
  };
}
