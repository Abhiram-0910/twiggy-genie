import fs from 'node:fs';
import path from 'node:path';
import {
  ALLERGENS,
  CHAT_ERROR_CODES,
  CITIES,
  CUISINES,
  MAX_MESSAGE_CHARS,
  publishedTools,
  REFUSAL_CODES,
  TOOLS,
  type RefusalCode,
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
import { parseMarkdownDoc } from './docs-markdown';
import { readClientStatuses } from './client-status';
import { loadEvalRuns } from './evals';
import { TOOL_EXAMPLES } from './tool-examples';
import { catalog } from '@/server/catalog';

export const DEFAULT_DOCS_ORIGIN = 'http://127.0.0.1:3001';

export type DocBlock =
  | { type: 'p'; text: string }
  | { type: 'quote'; label: string; text: string }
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

export type ToolPurpose = 'Find' | 'Cart' | 'Confirm' | 'After the order';

export type DocGoalCard = {
  href: string;
  title: string;
  summary: string;
};

export type DocPage = {
  slug: string;
  href: string;
  group: 'Getting started' | 'Tools' | 'Rules and flow' | 'Reference';
  subgroup?: ToolPurpose;
  codeTitle?: boolean;
  title: string;
  description: string;
  goals?: DocGoalCard[];
  sections: DocSection[];
  searchTerms?: string[];
};

export type DocNavEntry = {
  slug: string;
  href: string;
  mdHref: string;
  group: DocPage['group'];
  subgroup?: ToolPurpose;
  title: string;
  headings: { id: string; heading: string }[];
  searchTerms: string[];
};

export const REPO_URL = 'https://github.com/Abhiram-0910/twiggy-genie';
export const ISSUES_URL = 'https://github.com/Abhiram-0910/twiggy-genie/issues';

type JsonSchema = Record<string, unknown>;

function unwrapNullable(schema: JsonSchema): { inner: JsonSchema; nullable: boolean } {
  const variants = Array.isArray(schema.anyOf)
    ? (schema.anyOf as JsonSchema[])
    : Array.isArray(schema.oneOf)
      ? (schema.oneOf as JsonSchema[])
      : null;
  if (!variants) return { inner: schema, nullable: false };
  const nonNull = variants.filter((v) => v.type !== 'null');
  const nullable = nonNull.length < variants.length;
  if (nonNull.length === 1) return { inner: nonNull[0]!, nullable };
  return { inner: schema, nullable };
}

function typeLabel(raw: JsonSchema): string {
  const { inner, nullable } = unwrapNullable(raw);
  let base = 'object';
  if (Array.isArray(inner.enum)) {
    base = `enum (${(inner.enum as string[]).join(' | ')})`;
  } else if (typeof inner.const !== 'undefined') {
    base = `literal (${String(inner.const)})`;
  } else if (inner.type === 'array' && inner.items && typeof inner.items === 'object') {
    const item = unwrapNullable(inner.items as JsonSchema).inner;
    const itemType = Array.isArray(item.enum)
      ? (item.enum as string[]).join(' | ')
      : typeof item.type === 'string'
        ? item.type
        : 'object';
    base = `array<${itemType}>`;
  } else if (Array.isArray(inner.anyOf)) {
    base = (inner.anyOf as JsonSchema[]).map((v) => typeLabel(v)).join(' | ');
  } else if (typeof inner.type === 'string') {
    base = inner.type;
  }
  return nullable ? `${base} | null` : base;
}

function limitsLabel(raw: JsonSchema): string {
  const { inner } = unwrapNullable(raw);
  const parts: string[] = [];
  if (typeof inner.minimum === 'number') parts.push(`>= ${inner.minimum}`);
  if (typeof inner.exclusiveMinimum === 'number') parts.push(`> ${inner.exclusiveMinimum}`);
  if (typeof inner.maximum === 'number' && inner.maximum < Number.MAX_VALUE) parts.push(`<= ${inner.maximum}`);
  if (typeof inner.minLength === 'number') parts.push(`minLen ${inner.minLength}`);
  if (typeof inner.maxLength === 'number') parts.push(`maxLen ${inner.maxLength}`);
  if (typeof inner.maxItems === 'number') parts.push(`maxItems ${inner.maxItems}`);
  if (typeof inner.pattern === 'string') parts.push(`pattern ${inner.pattern}`);
  return parts.join(', ') || '—';
}

function defaultLabel(raw: JsonSchema): string {
  return typeof raw.default !== 'undefined' ? `\`${JSON.stringify(raw.default)}\`` : '—';
}

function inputRows(fields: ToolField[]): string[][] {
  return fields.map((f) => {
    const schema = f.schema as JsonSchema;
    return [
      f.name,
      typeLabel(schema),
      f.required ? 'yes' : 'optional',
      limitsLabel(schema),
      defaultLabel(schema),
    ];
  });
}

function flattenOutputFields(fields: ToolField[], prefix = ''): string[][] {
  const rows: string[][] = [];
  for (const f of fields) {
    const fullName = prefix ? `${prefix}.${f.name}` : f.name;
    const raw = f.schema as JsonSchema;
    const { inner } = unwrapNullable(raw);
    const note = typeof raw.description === 'string'
      ? raw.description
      : typeof inner.description === 'string'
        ? inner.description
        : '—';
    const limits = limitsLabel(raw);
    rows.push([
      fullName,
      typeLabel(raw),
      f.required ? 'yes' : 'optional',
      limits === '—' ? note : `${limits} — ${note}`,
    ]);

    if (inner.type === 'object' && inner.properties && typeof inner.properties === 'object') {
      const req = Array.isArray(inner.required) ? (inner.required as string[]) : [];
      const children: ToolField[] = Object.entries(inner.properties as Record<string, JsonSchema>).map(
        ([name, schema]) => ({ name, required: req.includes(name), schema: schema as ToolField['schema'] }),
      );
      rows.push(...flattenOutputFields(children, fullName));
    } else if (inner.type === 'array' && inner.items && typeof inner.items === 'object') {
      const item = unwrapNullable(inner.items as JsonSchema).inner;
      if (item.type === 'object' && item.properties && typeof item.properties === 'object') {
        const req = Array.isArray(item.required) ? (item.required as string[]) : [];
        const children: ToolField[] = Object.entries(item.properties as Record<string, JsonSchema>).map(
          ([name, schema]) => ({ name, required: req.includes(name), schema: schema as ToolField['schema'] }),
        );
        rows.push(...flattenOutputFields(children, `${fullName}[]`));
      }
    }
  }
  return rows;
}

const TOOL_GROUPS: Record<ToolName, ToolPurpose> = {
  search_restaurants: 'Find',
  get_menu: 'Find',
  add_to_cart: 'Cart',
  update_cart_item: 'Cart',
  view_cart: 'Cart',
  preview_order: 'Confirm',
  place_order: 'Confirm',
  track_order: 'After the order',
  cancel_order: 'After the order',
};

const TOOL_GUIDE: Record<ToolName, {
  devSummary: string;
  when: string;
  sentences: [string, string];
  errors: RefusalCode[];
  changes: string;
}> = {
  search_restaurants: {
    devSummary: 'Searches open or closed kitchens in a city against the user’s profile rules, conversation rules, and optional filters, returning per-rule dish counts and a safe nearest miss when nothing matches.',
    when: 'Call at the start of an order when the user names a dish, cuisine, spice level, price cap, or arrival limit, or when they ask what fits their rules. Pass sort ("price", "eta", or "rating") to rank all matching dishes before applying limit.',
    sentences: [
      'Order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I am vegetarian.',
      'Kuch mild South Indian dikhao Bengaluru mein, 400 ke andar.',
    ],
    errors: ['INVALID_INPUT', 'UNAUTHENTICATED', 'PROFILE_MISSING', 'TEMPORARY_ERROR'],
    changes: 'Read-only. Makes no changes to the cart, profile, confirmations, or orders.',
  },
  get_menu: {
    devSummary: 'Returns all 25 dishes of a restaurant with per-dish eligibility flags, block reasons, and estimated arrival minutes for the current user.',
    when: 'Call when you have a restaurant_id and want all 25 dishes with per-dish allowed/why flags and eta_minutes (omitted only on group-friend menus), or when a user asks what else a specific kitchen serves.',
    sentences: [
      'Show me everything on Sweet Corner 85’s menu.',
      'Is there a Jain dish at Spice Garden 22?',
    ],
    errors: ['INVALID_INPUT', 'UNAUTHENTICATED', 'PROFILE_MISSING', 'NOT_FOUND', 'TEMPORARY_ERROR'],
    changes: 'Read-only. Makes no changes to the cart, profile, confirmations, or orders.',
  },
  add_to_cart: {
    devSummary: 'Adds a dish by dish_id to the user’s single-restaurant cart after enforcing diet, allergen, area, open-status, and cart limits.',
    when: 'Call after choosing an exact dish_id from search_restaurants or get_menu. Never pass a dish name alone because names repeat with different prices.',
    sentences: [
      'Add one Mysore Masala Dosa from Sweet Corner 85.',
      'Put two plates of kadai paneer in my cart, and no dairy for this order.',
    ],
    errors: [
      'INVALID_INPUT', 'UNAUTHENTICATED', 'PROFILE_MISSING', 'NOT_FOUND',
      'DIET_CONFLICT', 'ALLERGEN_CONFLICT', 'RESTAURANT_CLOSED', 'OUT_OF_AREA',
      'OTHER_RESTAURANT_IN_CART', 'OVER_LIMIT', 'TEMPORARY_ERROR',
    ],
    changes: 'Creates or increments the dish row in `cart_item` with its optional `kitchen_requests`, persists any stricter `diet`, `exclude_allergens`, or `max_price` in `cart.asked_for`, increments `cart.version` (invalidating older confirmations), and clears prior items first if `replace_cart` is true.',
  },
  update_cart_item: {
    devSummary: 'Updates the quantity of a dish already in the cart (or removes the row when quantity is 0) and bumps the cart version.',
    when: 'Call when the user changes quantity ("make it two", "remove the dosa") or swaps a dish in an existing cart.',
    sentences: [
      'Make it two portions.',
      'Remove the dosa from my cart.',
    ],
    errors: ['INVALID_INPUT', 'UNAUTHENTICATED', 'NOT_FOUND', 'DIET_CONFLICT', 'ALLERGEN_CONFLICT', 'OVER_LIMIT', 'TEMPORARY_ERROR'],
    changes: 'Updates quantity and `kitchen_requests` in `cart_item` (or deletes the row when `quantity` is `0`), increments `cart.version` (invalidating open confirmations), and clears `cart.asked_for` food rules and limits when the cart becomes empty while preserving any unanswered safety question (`open`) until answered.',
  },
  view_cart: {
    devSummary: 'Returns the user’s current cart, restaurant card, line items, total in rupees, and active conversation rules.',
    when: 'Call to inspect current lines, quantities, item prices, and subtotal before editing or previewing.',
    sentences: [
      'What is in my cart right now?',
      'Kitna total hua abhi tak?',
    ],
    errors: ['INVALID_INPUT', 'UNAUTHENTICATED', 'TEMPORARY_ERROR'],
    changes: 'Read-only. Makes no changes to the cart, confirmations, or orders.',
  },
  preview_order: {
    devSummary: 'Validates the cart against all five server checks and optional limits, returning a deterministic receipt and a 10-minute confirmation_id bound to that exact cart.',
    when: 'Call before asking the user to confirm. Always show the returned 5 checks, total, ETA, and not_known warnings before calling place_order.',
    sentences: [
      'Check the bill and make sure it reaches within 30 minutes and under ₹300.',
      'Show me the final receipt before I say yes.',
    ],
    errors: [
      'INVALID_INPUT', 'UNAUTHENTICATED', 'PROFILE_MISSING', 'CART_EMPTY',
      'OUT_OF_AREA', 'DIET_CONFLICT', 'ALLERGEN_CONFLICT', 'RESTAURANT_CLOSED',
      'OVER_LIMIT', 'TOO_SLOW', 'TEMPORARY_ERROR',
    ],
    changes: `Stores a stage-1 \`confirmation\` row (SHA-256 id hash, cart fingerprint, optional \`max_total\` / \`max_eta_minutes\`, ${CONFIRMATION_MINUTES}-minute expiry) and persists any stricter rules passed here. If preview fails on a non-empty cart, increments \`cart.version\` to invalidate stale confirmations. Places no order.`,
  },
  place_order: {
    devSummary: 'Executes checkout inside a cart-locked transaction using an unexpired, unused confirmation_id from preview_order, enforcing the two-step threshold above profile budget or ₹2,000.',
    when: 'Call only after showing the preview receipt and receiving an explicit yes from the user. Pass the stage-1 id first; if it returns SECOND_CONFIRMATION_NEEDED, ask again and call once more with the new stage-2 id.',
    sentences: [
      'Yes, place the order.',
      'Yes, order anyway even though it is over my ₹500 budget.',
    ],
    errors: [
      'INVALID_INPUT', 'UNAUTHENTICATED', 'PROFILE_MISSING', 'CART_EMPTY',
      'OUT_OF_AREA', 'DIET_CONFLICT', 'ALLERGEN_CONFLICT', 'RESTAURANT_CLOSED',
      'OVER_LIMIT', 'TOO_SLOW', 'SECOND_CONFIRMATION_NEEDED', 'CONFIRMATION_INVALID',
      'CONFIRMATION_EXPIRED', 'CONFIRMATION_USED', 'CART_CHANGED', 'TEMPORARY_ERROR',
    ],
    changes: 'Marks the stage-1 confirmation as used. On second confirmation it writes a stage-2 confirmation row and orders nothing; otherwise it locks the cart row, creates a permanent `order` row with frozen receipt JSON and `status_history`, clears `cart_item`, food rules/limits, and active `group_cart`, increments `cart.version`, and keeps any unanswered safety question (`open`) until answered.',
  },
  track_order: {
    devSummary: 'Computes the simulated order status, transition history, countdown to the next stage, and cancellation eligibility from placed_at.',
    when: 'Call when the user asks where their order is or wants the current simulated stage and time to the next stage.',
    sentences: [
      'Where is my order now?',
      'Mera order kab tak aayega?',
    ],
    errors: ['INVALID_INPUT', 'UNAUTHENTICATED', 'NOT_FOUND', 'TEMPORARY_ERROR'],
    changes: 'Read-only. Derives the current simulator stage from `placed_at`, `cancelled_at` and the answers of the kitchen without mutating any row. An order with `kitchen_requests` also returns `waiting_for` and `waiting_until`; `help_url` leads the user to this order on the web.',
  },
  cancel_order: {
    devSummary: 'Cancels an order while its simulated stage is PLACED or ACCEPTED, recording cancelled_at and returning the updated status history.',
    when: 'Call when the user asks to cancel an active order. Succeeds only while status is PLACED or ACCEPTED.',
    sentences: [
      'Cancel my last order.',
      'Order cancel kar do please.',
    ],
    errors: ['INVALID_INPUT', 'UNAUTHENTICATED', 'NOT_FOUND', 'CANNOT_CANCEL', 'TEMPORARY_ERROR'],
    changes: 'Sets `cancelled_at` on the matching `order` row if status is `PLACED` or `ACCEPTED`. Otherwise returns `CANNOT_CANCEL` and leaves the order active.',
  },
};

const REFUSAL_NOTES: Record<RefusalCode, [string, string]> = {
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

function buildToolDocs(): DocPage[] {
  const tools = publishedTools();
  const purposes: ToolPurpose[] = ['Find', 'Cart', 'Confirm', 'After the order'];

  const overview: DocPage = {
    slug: 'tools',
    href: '/docs/tools',
    group: 'Tools',
    title: 'MCP tools overview',
    description: `All ${tools.length} tools published on POST /mcp, grouped by purpose and generated from src/contract/tools.ts.`,
    searchTerms: ['mcp', 'tools', 'find', 'cart', 'confirm', 'after the order'],
    sections: [
      {
        id: 'contract',
        heading: 'How the contract works',
        blocks: [
          {
            type: 'p',
            text: `Both web chat (Genie) and external MCP assistants call these ${tools.length} tools on /mcp. Argument aliases such as dishId or qty are normalised before validation, while unknown arguments that look like food rules or limits fail with INVALID_INPUT.`,
          },
        ],
      },
      ...purposes.map((purpose) => {
        const groupTools = tools.filter((t) => TOOL_GROUPS[t.name] === purpose);
        return {
          id: purpose.toLowerCase().replace(/\s+/g, '-'),
          heading: purpose,
          blocks: [
            {
              type: 'links' as const,
              items: groupTools.map((t) => ({
                href: `/docs/tools/${t.name}`,
                label: t.name,
                note: `${TOOLS[t.name].readOnly ? 'Read-only' : 'Mutates state'}: ${TOOL_GUIDE[t.name].devSummary}`,
              })),
            },
          ],
        };
      }),
    ],
  };

  const perTool: DocPage[] = tools.map((tool) => {
    const example = TOOL_EXAMPLES[tool.name as ToolName];
    const guide = TOOL_GUIDE[tool.name as ToolName];
    const inputFieldNames = tool.input.map((f) => f.name);
    const outputFieldNames = tool.output.map((f) => f.name);

    return {
      slug: `tools/${tool.name}`,
      href: `/docs/tools/${tool.name}`,
      group: 'Tools',
      subgroup: TOOL_GROUPS[tool.name],
      codeTitle: true,
      title: tool.name,
      description: guide.devSummary,
      searchTerms: [...inputFieldNames, ...outputFieldNames, ...guide.errors, guide.changes],
      sections: [
        {
          id: 'what-and-when',
          heading: 'What it does and when to use it',
          blocks: [
            { type: 'p', text: guide.when },
            { type: 'quote', label: 'What the assistant reads', text: tool.description },
            {
              type: 'ul',
              items: [
                `Purpose group: ${TOOL_GROUPS[tool.name]} (${tool.title})`,
                `readOnlyHint: ${TOOLS[tool.name].readOnly} (${TOOLS[tool.name].readOnly ? 'does not modify state' : 'may modify state'})`,
                `destructiveHint: ${TOOLS[tool.name].destructive}`,
                `idempotentHint: ${TOOLS[tool.name].idempotent}`,
                'openWorldHint: false (closed to the Twiggy contest catalogue and your user state)',
              ],
            },
          ],
        },
        {
          id: 'sentences',
          heading: 'Two sentences a person might say',
          blocks: [
            { type: 'ul', items: guide.sentences },
          ],
        },
        {
          id: 'input',
          heading: 'Input',
          blocks: tool.input.length
            ? [
                {
                  type: 'table',
                  headers: ['Name', 'Type', 'Required', 'Limits', 'Default'],
                  rows: inputRows(tool.input),
                },
              ]
            : [{ type: 'p', text: 'Takes no input arguments ({}).' }],
        },
        {
          id: 'output',
          heading: 'Output',
          blocks: [
            {
              type: 'p',
              text: 'Returned in structuredContent and JSON text content[0].text. On a rule refusal, isError is true and ok is false with a refusal object.',
            },
            {
              type: 'table',
              headers: ['Name', 'Type', 'Required', 'Limits / Notes'],
              rows: flattenOutputFields(tool.output),
            },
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
        {
          id: 'errors',
          heading: 'Errors it can return',
          blocks: [
            {
              type: 'table',
              headers: ['Code', 'HTTP', 'When'],
              rows: guide.errors.map((code) => [code, ...REFUSAL_NOTES[code]]),
            },
          ],
        },
        {
          id: 'changes',
          heading: 'What it changes',
          blocks: [{ type: 'p', text: guide.changes }],
        },
      ],
    };
  });

  return [overview, ...perTool];
}

function loadVoiceDoc(): DocPage | null {
  const voicePath = path.join(process.cwd(), 'docs', 'voice.md');
  if (!fs.existsSync(voicePath)) return null;
  const raw = fs.readFileSync(voicePath, 'utf8');
  return {
    ...parseMarkdownDoc(raw, {
      slug: 'voice',
      href: '/docs/voice',
      group: 'Rules and flow',
      fallbackTitle: 'The voice of Genie',
      fallbackDescription: 'How spoken ordering works with Google Live API, browser fallback, and code-enforced confirmation checks.',
    }),
    searchTerms: ['voice', 'microphone', 'gemini-4-live', 'spoken', 'hindi', 'telugu', 'hinglish'],
  };
}

function duplicateDishNameStats() {
  const names = new Map<string, number[]>();
  for (const { restaurant_id, name, price } of catalog.dishes) {
    const key = `${restaurant_id}\0${name}`;
    names.set(key, [...(names.get(key) ?? []), price]);
  }
  const repeatedGroups = [...names.values()].filter((prices) => prices.length > 1).length;
  const distinctPriceGroups = [...names.values()].filter((prices) => new Set(prices).size > 1).length;
  return { repeatedGroups, distinctPriceGroups };
}

export function getDocs(origin = DEFAULT_DOCS_ORIGIN): DocPage[] {
  const runs = loadEvalRuns();
  const latestRun = runs[0];
  const voiceDoc = loadVoiceDoc();
  const { repeatedGroups, distinctPriceGroups } = duplicateDishNameStats();
  const clientStatus = readClientStatuses();

  const coreBeforeTools: DocPage[] = [
    {
      slug: 'quickstart',
      href: '/docs',
      group: 'Getting started',
      title: 'Quickstart',
      description: 'Pick a path by goal or walk through local setup, token minting, and an inspected order.',
      goals: [
        {
          href: '/order',
          title: 'Order in the browser',
          summary: 'Open web chat with Genie, edit rules or dishes by hand, and see the 5-check bill before saying yes.',
        },
        {
          href: '/assistants',
          title: 'Connect an assistant',
          summary: 'Copy /mcp, mint a guest token, and connect Claude Code, Cursor, VS Code, Gemini CLI, or MCP Inspector.',
        },
        {
          href: '/docs/food-rules',
          title: 'Understand the rules',
          summary: 'Read how diets, 7 labelled allergens, unlabelled foods, limits, and confirmation fingerprints work in code.',
        },
      ],
      searchTerms: ['quickstart', 'getting started', 'goal', 'mcp', 'local'],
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
                'Point your MCP client (Claude Code, Cursor, VS Code, Gemini CLI, or MCP Inspector) to /mcp with Authorization: Bearer <token>.',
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
      searchTerms: ['token', 'bearer', 'api_token', 'eval/token', 'revoke', 'hash'],
      sections: [
        {
          id: 'guest-token',
          heading: 'Guest token (no login)',
          blocks: [
            {
              type: 'p',
              text: `POST /api/eval/token creates a fresh user with the supplied city, diet, allergens, and optional budget, then returns a reusable bearer token valid across repeated /mcp calls until ${TEST_TOKEN_LIFETIME_END} (the secret value itself is shown once). Rate limited to ${TEST_TOKENS_PER_WINDOW} tokens per ${TEST_TOKEN_WINDOW_MINUTES} minutes per IP.`,
            },
            {
              type: 'code',
              label: 'curl example',
              code: `curl -fsS ${origin}/api/eval/token \\\n  -H "content-type: application/json" \\\n  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'`,
            },
          ],
        },
        {
          id: 'account-token',
          heading: 'Account keys and revocation',
          blocks: [
            {
              type: 'p',
              text: 'Signed-in users can call `POST /api/tokens` (or click "Make a key" on /profile) to create a bearer token tied to their saved profile. The database stores only the SHA-256 hash of each secret (no `last_used` timestamp is stored).',
            },
            {
              type: 'p',
              text: '`GET /api/tokens` lists active keys with portable metadata (`id`, `made_at`, `expires_at`, where `id` is an HMAC of the token hash). `DELETE /api/tokens/{id}` ("End this key" on /profile) ends one key, and `DELETE /api/tokens` ("End all keys", shown on /profile when two or more active keys exist) revokes every key at once.',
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
      description: 'Streamable HTTP setup for Claude Code, Cursor, VS Code, Gemini CLI, and MCP Inspector.',
      searchTerms: ['claude', 'claude code', 'cursor', 'vscode', 'gemini cli', 'httpUrl', 'inspector'],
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
              text: 'Use the interactive configurator on /assistants for copy-ready snippets, the Cursor install link, and client-specific URLs (?client=claude, claude-code, cursor, vscode, gemini-cli, inspector, other):',
            },
            {
              type: 'ul',
              items: [
                `Claude on the web (${clientStatus.claude}): add a custom connector with ${origin}/mcp, sign in and allow it.`,
                `ChatGPT on the web (${clientStatus.chatgpt}): add a custom MCP server with ${origin}/mcp, pick OAuth, sign in and allow it. The clients below work with a key.`,
                `Claude Code (${clientStatus['claude-code']}): run claude mcp add --transport http twiggy "${origin}/mcp" --header "Authorization: Bearer $TWIGGY_TOKEN" (see /docs/claude-code).`,
                `Cursor (${clientStatus.cursor}): .cursor/mcp.json with "url": "${origin}/mcp" and "Authorization: Bearer \${env:TWIGGY_TOKEN}", or the install link on /assistants.`,
                `VS Code (${clientStatus.vscode}): .vscode/mcp.json with "type": "http", "url": "${origin}/mcp", and a password prompt input.`,
                `Gemini CLI (${clientStatus['gemini-cli']}): ~/.gemini/settings.json with "httpUrl": "${origin}/mcp" and "headers": { "Authorization": "Bearer $TWIGGY_TOKEN" }.`,
                `MCP Inspector (${clientStatus.inspector}): run the CLI check below. Its first line waits for your token and shows nothing while you paste it, so the token stays out of your shell history.`,
              ],
            },
            {
              type: 'code',
              label: 'MCP Inspector check (bash or zsh)',
              code: `read -rs TWIGGY_TOKEN && export TWIGGY_TOKEN\nexport TWIGGY_URL="${origin}"\nnpx --yes @modelcontextprotocol/inspector@2.20.0 \\\n  --cli "$TWIGGY_URL/mcp" --transport http \\\n  --method tools/list --header "Authorization: Bearer $TWIGGY_TOKEN"`,
            },
          ],
        },
      ],
    },
    {
      slug: 'claude-code',
      href: '/docs/claude-code',
      group: 'Getting started',
      title: 'Claude Code',
      description: 'Connect Twiggy’s /mcp endpoint to Claude Code in the terminal using Streamable HTTP and an environment variable for your bearer token.',
      searchTerms: ['claude code', 'terminal', 'cli', 'mcp.json', 'TWIGGY_TOKEN', 'claude mcp add'],
      sections: [
        {
          id: 'set-token',
          heading: 'Set your token in the shell',
          blocks: [
            {
              type: 'p',
              text: 'Mint a guest token from /docs/get-a-token or create an account key on /profile. Run this line, paste the token and press Enter. Nothing appears while you paste, and the token does not go into your shell history.',
            },
            {
              type: 'code',
              label: 'Read the token without showing it (bash or zsh)',
              code: 'read -rs TWIGGY_TOKEN && export TWIGGY_TOKEN',
            },
          ],
        },
        {
          id: 'terminal-command',
          heading: 'Add Twiggy from the terminal',
          blocks: [
            {
              type: 'p',
              text: `Register the Streamable HTTP endpoint (${origin}/mcp) with \`claude mcp add --transport http\` (status: ${clientStatus['claude-code']}). Claude Code saves the token in its own settings, \`~/.claude.json\`. Pass \`--scope user\` if you want Twiggy available across every project instead of only the current folder.`,
            },
            {
              type: 'code',
              label: 'Claude Code CLI',
              code: `claude mcp add --transport http twiggy "${origin}/mcp" \\\n  --header "Authorization: Bearer $TWIGGY_TOKEN"\nclaude mcp list`,
            },
          ],
        },
        {
          id: 'project-config',
          heading: 'Or commit .mcp.json without secrets',
          blocks: [
            {
              type: 'p',
              text: 'Claude Code expands `${VAR}` placeholders inside `.mcp.json` at runtime, so the checked-in file never contains a real bearer token.',
            },
            {
              type: 'code',
              label: '.mcp.json',
              code: JSON.stringify({
                mcpServers: {
                  twiggy: {
                    type: 'http',
                    url: `${origin}/mcp`,
                    headers: {
                      Authorization: 'Bearer ${TWIGGY_TOKEN}',
                    },
                  },
                },
              }, null, 2),
            },
          ],
        },
        {
          id: 'verify',
          heading: 'First check',
          blocks: [
            {
              type: 'p',
              text: 'Start a Claude Code session in the folder, confirm Twiggy appears with all 9 tools, and ask: "Order something spicy under ₹300 that arrives in 30 minutes, no peanuts." See /assistants?client=claude-code for troubleshooting.',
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
      searchTerms: ['confirmation_id', 'fingerprint', 'preview', 'place_order', 'CART_CHANGED'],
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
      searchTerms: ['diet', 'allergens', 'unlabelled', 'veg', 'jain', 'eggetarian', 'nonveg', 'peanut'],
      sections: [
        {
          id: 'diets',
          heading: 'Diets',
          blocks: [
            {
              type: 'p',
              text: `Four diets, from loose to strict: \`nonveg\` allows every dish. \`eggetarian\` allows vegetarian dishes and dishes with egg. \`veg\` allows vegetarian dishes only. \`jain\` allows only vegetarian dishes that the dataset marks as Jain-friendly. A diet named in chat or in a tool call counts only when it is stricter than the one in the profile. Nothing can loosen a profile diet.`,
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
            {
              type: 'p',
              text: 'A dislike is something else. "No onion" without a word about an allergy goes into kitchen_requests of that dish, and the kitchen answers before it cooks. An allergy sent as a request is refused with ALLERGEN_CONFLICT: it belongs in exclude_allergens.',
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
      searchTerms: ['budget', 'max_price', 'max_total', '2000', 'SECOND_CONFIRMATION_NEEDED'],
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
      searchTerms: ['eta', 'travel', 'haversine', 'city_middle', 'prep_minutes'],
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
      searchTerms: ['status', 'PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'SSE'],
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
              text: 'Status is computed deterministically from `placed_at` and `cancelled_at`. Order tools (`place_order`, `track_order`, `cancel_order`), `GET /api/orders`, and `GET /api/orders/{id}/stream` include `status_history` with each reached stage and its UTC `reached_at` timestamp. The SSE stream pushes updates with 5-second heartbeats and closes after 280 seconds or on terminal state.',
            },
          ],
        },
      ],
    },
    ...(voiceDoc ? [voiceDoc] : []),
    {
      slug: 'errors',
      href: '/docs/errors',
      group: 'Reference',
      title: 'Errors',
      description: 'Every refusal code and web chat error code returned by Twiggy.',
      searchTerms: [...REFUSAL_CODES, ...CHAT_ERROR_CODES],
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
      description: 'Every numeric limit and what happens when it is hit, read from src/contract/policy.ts, src/contract/chat.ts, and src/agent/turn.ts.',
      searchTerms: ['limits', 'rate limit', 'budget', '20', '2000', '60', '120', '500', '45s', '8 steps'],
      sections: [
        {
          id: 'policy-constants',
          heading: 'Code-enforced limits',
          blocks: [
            {
              type: 'table',
              headers: ['Limit', 'Number', 'What happens when reached'],
              rows: [
                ['Max quantity per dish', `${MAX_QUANTITY}`, 'add_to_cart and update_cart_item refuse with INVALID_INPUT.'],
                ['Max profile budget', `₹${MAX_PROFILE_BUDGET.toLocaleString('en-IN')}`, 'Profile update and token minting refuse with INVALID_INPUT.'],
                ['Second confirmation threshold', `₹${ASK_AGAIN_ABOVE.toLocaleString('en-IN')}`, 'First place_order refuses with SECOND_CONFIRMATION_NEEDED and returns a stage-2 confirmation_id.'],
                ['Confirmation id lifetime', `${CONFIRMATION_MINUTES} minutes`, 'place_order refuses with CONFIRMATION_EXPIRED; call preview_order again.'],
                ['Group link lifetime', `${GROUP_HOURS} hours`, 'Group join/view stops working and returns NOT_FOUND.'],
                ['Max friends per group', `${MAX_FRIENDS}`, 'New friends trying to join receive INVALID_INPUT.'],
                ['Web chat messages per 24h', `${CHAT_MESSAGES_PER_DAY} per user`, 'POST /api/chat returns DAILY_LIMIT; manual browse, search, cart, and order keep working.'],
                ['Max chat message length', `${MAX_MESSAGE_CHARS} characters`, 'POST /api/chat rejects longer messages with INVALID_INPUT.'],
                ['Agent steps per chat turn', '8 steps', 'Genie stops after 8 model steps and emits STEP_LIMIT if no question, receipt, or order completed.'],
                ['Agent answer timeout', '45 seconds', 'Genie aborts the model run and emits TIME_LIMIT.'],
                ['Search restaurants returned', `${DEFAULT_SEARCH_RESTAURANTS} default / ${MAX_SEARCH_RESTAURANTS} max`, 'More than 20 requested is refused with INVALID_INPUT.'],
                ['Dishes shown per restaurant in search', `${DISHES_PER_RESTAURANT}`, 'At most 5 top-ranked fitting dishes per kitchen appear in search_restaurants; call get_menu for all 25.'],
                ['Spice levels (spicy / mild)', `${SPICY_MINIMUM}+ spicy / 0..${MILD_MAXIMUM} mild`, 'Filters dishes by spice_level in search_restaurants.'],
                ['Order history returned', `${ORDER_HISTORY_LIMIT} orders`, 'GET /api/orders returns up to the newest 50 orders for the user.'],
                ['Test token creation rate limit', `${TEST_TOKENS_PER_WINDOW} / ${TEST_TOKEN_WINDOW_MINUTES} min per IP`, 'POST /api/eval/token answers HTTP 429 RATE_LIMITED until the window slides.'],
                ['Sign-in / auth request rate limit', 'Per IP and route', 'Better Auth stores database-backed request counters per IP address and route (excluding /get-session).'],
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
      searchTerms: ['group', 'friends', 'host', 'link_hash'],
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
      searchTerms: ['evals', 'haiku', 'gemini', 'regrade', '40 intents'],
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
              code: 'npm run evals -- --model anthropic/claude-haiku-5.5 --max-rupees 15 --parallel 4\nAICREDITS_API_KEY= npm run evals -- --model gemini-3.5-flash-lite --parallel 1 --message-interval-ms 25000\nnode_modules/.bin/tsx evals/regrade.ts evals/runs/*/report.json',
            },
          ],
        },
      ],
    },
    {
      slug: 'questions-and-problems',
      href: '/docs/questions-and-problems',
      group: 'Reference',
      title: 'Questions and problems',
      description: 'Answers to common questions about dishes, allergies, confirmation ids, and reporting issues.',
      searchTerms: ['faq', 'questions', 'problems', 'issues', 'report', 'same name', 'city_middle'],
      sections: [
        {
          id: 'common-questions',
          heading: 'Common questions',
          blocks: [
            {
              type: 'ul',
              items: [
                `Why do two dishes have the same name at one restaurant? The contest dataset has ${distinctPriceGroups} duplicate dish names inside the same kitchen with different prices (out of ${repeatedGroups} repeated restaurant-dish names). Rava Upma at Chaat Hub 1 costs ₹343 as one dish and ₹286 as another. Always pass \`dish_id\` (like \`D2114\`), never a name string.`,
                'Why does Twiggy ask before adding an unlabelled allergy like mustard or sesame? The dataset labels only 7 allergens (`dairy`, `egg`, `gluten`, `peanut`, `shellfish`, `soy`, `tree_nut`). Twiggy never guesses or calls a dish "safe" for unlabelled foods.',
                'Why are restaurant descriptions missing from search and menus? Eight descriptions in the dataset carry prompt injections. `toRestaurantCard()` drops `description`, `lat`, and `lng` before any tool or API route responds.',
                'Why does ETA say "city_middle" for guests? Guest and `/api/eval/token` profiles have no map coordinates, so `deliveryPoint()` measures straight-line travel from the mean coordinates of that city’s 20 restaurants.',
                'Why did my confirmation_id fail with CART_CHANGED? Any cart edit, profile save, group update, or refused preview increments `cart.version`, invalidating earlier ids even if you undo the edit.',
                'Why does my spoken "yes" not order when the browser microphone is used? A bare yes counts only after Genie has read the bill aloud, and only the live voice does that. Say "place the order" instead: it orders the bill on your screen in both ways.',
              ],
            },
          ],
        },
        {
          id: 'report-problem',
          heading: 'Report a problem',
          blocks: [
            {
              type: 'p',
              text: `No private email address is published on the site. If you hit a server error ending in (Request <id>), note that request id and open an issue at ${ISSUES_URL}. The repository is public.`,
            },
            {
              type: 'links',
              items: [
                { href: '/assistants?client=other#troubleshooting', label: 'MCP client troubleshooting', note: '401, expired tokens, field names, and rate limits' },
                { href: '/docs/errors', label: 'All refusal and chat error codes', note: 'Exact HTTP status and recovery steps' },
                { href: '/status', label: 'Live system status', note: 'Run real Web, Database, and /mcp checks now' },
              ],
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
      searchTerms: ['changelog', 'releases', 'commits'],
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
    mdHref: `/raw/docs/${doc.slug}.md`,
    group: doc.group,
    subgroup: doc.subgroup,
    title: doc.title,
    headings: doc.sections.map((s) => ({ id: s.id, heading: s.heading })),
    searchTerms: doc.searchTerms ?? [],
  }));
}

export function findDoc(slugParts: string[] | undefined, origin = DEFAULT_DOCS_ORIGIN): {
  doc: DocPage;
  prev: DocNavEntry | null;
  next: DocNavEntry | null;
} | null {
  const docs = getDocs(origin);
  const target = !slugParts || slugParts.length === 0 ? 'quickstart' : slugParts.join('/');
  const index = docs.findIndex((d) => d.slug === target);
  if (index < 0) return null;
  const toNav = (d: DocPage): DocNavEntry => ({
    slug: d.slug,
    href: d.href,
    mdHref: `/raw/docs/${d.slug}.md`,
    group: d.group,
    subgroup: d.subgroup,
    title: d.title,
    headings: d.sections.map((s) => ({ id: s.id, heading: s.heading })),
    searchTerms: d.searchTerms ?? [],
  });
  return {
    doc: docs[index]!,
    prev: index > 0 ? toNav(docs[index - 1]!) : null,
    next: index + 1 < docs.length ? toNav(docs[index + 1]!) : null,
  };
}
