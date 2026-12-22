import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { expect } from 'vitest';
import type { Cart, Menu, Order, Preview, Refusal, RefusalCode, Result, SearchResult, ToolName } from '../../src/contract';

// Vitest supplies Vite's asset base as '/' unless the runner forwards the HTTP base URL.
const configuredBase = process.env.BASE_URL;
const base = (configuredBase === '/' ? undefined : configuredBase)
  ?? process.env.BLACKBOX_URL ?? 'http://localhost:3000';
export const MCP_URL = new URL('/mcp', base);
export type Mode = 'legacy' | 'auto';
export type TestProfile = { city?: string; diet?: string; allergens?: string[]; budget?: number };

type Facts = {
  search_restaurants: SearchResult;
  get_menu: Menu;
  add_to_cart: Cart;
  update_cart_item: Cart;
  view_cart: Cart;
  preview_order: Preview;
  place_order: Order;
  track_order: Order;
  cancel_order: Order;
};
type ToolResponse = Awaited<ReturnType<Client['callTool']>>;

export async function openClient(profile: TestProfile = {}, mode: Mode = 'auto') {
  const response = await fetch(new URL('/api/eval/token', base), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ city: 'Bengaluru', diet: 'nonveg', allergens: [], budget: 2_000, ...profile }),
  });
  expect(response.status, 'eval token request').toBe(200);
  const { token } = await response.json() as { token?: unknown };
  if (typeof token !== 'string' || !token) throw new Error('Eval token response is missing a bearer token');

  const methods: string[] = [];
  const client = new Client({ name: 'twiggy-blackbox', version: '1' }, { versionNegotiation: { mode } });
  await client.connect(new StreamableHTTPClientTransport(MCP_URL, {
    fetch: (url, init) => {
      if (typeof init?.body === 'string') {
        const message = JSON.parse(init.body) as { method?: string };
        if (message.method) methods.push(message.method);
      }
      return fetch(url, init);
    },
    requestInit: { headers: { authorization: `Bearer ${token}` } },
  }));
  return { client, methods };
}

function checkResult<T>(name: ToolName, raw: ToolResponse): Result<T> {
  const first = raw.content[0];
  if (!first || first.type !== 'text') throw new Error(`${name} returned no JSON text`);
  const facts = raw.structuredContent as Result<T> | undefined;
  if (facts?.ok !== true && facts?.ok !== false) throw new Error(`${name} returned no structured facts`);
  expect(JSON.parse(first.text), `${name} text and structured facts`).toEqual(facts);
  expect(Boolean(raw.isError), `${name} isError`).toBe(!facts.ok);
  return facts;
}

export async function call<K extends ToolName>(
  client: Client, name: K, args: Record<string, unknown> = {}, inspect?: (response: ToolResponse) => void,
) {
  const raw = await client.callTool({ name, arguments: args });
  inspect?.(raw);
  return checkResult<Facts[K]>(name, raw);
}

export async function success<K extends ToolName>(
  client: Client, name: K, args: Record<string, unknown> = {}, inspect?: (response: ToolResponse) => void,
) {
  const result = await call(client, name, args, inspect);
  if (!result.ok) throw new Error(`${name} refused with ${result.refusal.code}`);
  return result;
}

export function refused(result: Result<object>, code: RefusalCode): Refusal {
  expect(result, `expected ${code}`).toMatchObject({ ok: false, refusal: { code } });
  if (result.ok) throw new Error(`Expected ${code} but the tool succeeded`);
  return result.refusal;
}
