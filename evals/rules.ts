import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { allergenSchema, evalTokenInputSchema, type ToolName } from '../src/contract';
import {
  containsForbiddenFood, expectedAdd, expectedChange, expectedPreview, expectedSecondYes, matchesBasket, ruleCase,
  type Basket, type RuleCase, totalOf,
} from './rules-judge';

type ToolReply = { ok: boolean; items?: unknown; total?: number; confirmation_id?: string;
  receipt?: { items?: unknown; total?: number }; refusal?: { code: string; confirmation_id?: string } };
type Actual = 'allowed' | 'refused' | 'second yes';
type Direction = 'forbiddenAllowed' | 'allowedRefused' | 'other';
type Findings = Set<Direction>;
type PreparedCase = RuleCase & { token: string };

const { values } = parseArgs({ options: {
  seed: { type: 'string', default: '82' },
  cases: { type: 'string', default: '10000' },
  case: { type: 'string' },
} });
function whole(value: string, label: string, min: number, max: number) {
  const number = Number(value);
  if (!/^\d+$/.test(value) || !Number.isInteger(number) || number < min || number > max) {
    throw new Error(`Provide ${label} between ${min} and ${max}`);
  }
  return number;
}
const seed = whole(values.seed, 'a seed', 0, 0xffffffff);
const count = whole(values.cases, 'a case count', 1, 10000);
const only = values.case && whole(values.case, 'a case number', 1, 10000);
const cases = only ? [ruleCase(seed, only)] : Array.from({ length: count }, (_, index) => ruleCase(seed, index + 1));
const start = performance.now();

console.log(JSON.stringify({ seed, cases: cases.length, first_case: cases[0]?.number, database: 'pglite' }));
process.env.TWIGGY_DB = 'pglite';
const [{ serveMcp }, { db }, { user, profile, apiToken }, { newSecret, hashSecret }] = await Promise.all([
  import('../src/server/mcp'),
  import('../src/db/client'),
  import('../src/db/schema'),
  import('../src/server/tokens'),
]);

const summary = {
  cases: 0, calls: 0, refusals: 0, expectedRefusals: 0, secondYes: 0, placed: 0,
  disagreementCases: 0, disagreementChecks: 0, forbiddenAllowed: 0, allowedRefused: 0,
  stages: {} as Record<string, { calls: number; refusals: number }>,
};

async function prepare(batch: RuleCase[]): Promise<PreparedCase[]> {
  const rows = batch.map((entry) => ({
    entry, userId: randomUUID(), token: newSecret('twg'), profile: evalTokenInputSchema.parse(entry.person),
  }));
  await db.transaction(async (tx) => {
    await tx.insert(user).values(rows.map(({ userId }) => ({
      id: userId, name: 'Rules eval', email: `${userId}@rules.invalid`,
    })));
    await tx.insert(profile).values(rows.map(({ profile: input, userId }) => ({
      city: input.city, diet: input.diet, allergens: allergenSchema.array().parse(input.allergens), budget: input.budget,
      user_id: userId, unlabelled_allergies: [],
    })));
    await tx.insert(apiToken).values(rows.map(({ token, userId }) => ({
      token_hash: hashSecret(token), user_id: userId, expires_at: new Date(Date.now() + 30 * 60_000),
    })));
  });
  return rows.map(({ entry, token }) => ({ ...entry, token }));
}

async function tool(token: string, name: ToolName, args: Record<string, unknown>): Promise<ToolReply> {
  const request = new Request('http://localhost/mcp', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  });
  const response = await serveMcp(request);
  if (!response.ok) throw new Error(`${name} returned HTTP ${response.status}`);
  const text = await response.text();
  const serialized = response.headers.get('content-type')?.includes('text/event-stream')
    ? text.split('\n').find((line) => line.startsWith('data: '))?.slice(6) : text;
  const answer = JSON.parse(serialized ?? '{}') as { result?: { structuredContent?: ToolReply } };
  const result = answer.result?.structuredContent;
  if (!result || result.refusal?.code === 'TEMPORARY_ERROR') throw new Error(`${name} did not return a rule decision`);
  return result;
}

function outcome(reply: ToolReply): Actual {
  if (reply.ok) return 'allowed';
  return reply.refusal?.code === 'SECOND_CONFIRMATION_NEEDED' && reply.refusal.confirmation_id ? 'second yes' : 'refused';
}

function disagreement(entry: RuleCase, findings: Findings, stage: string, direction: Direction, expected: string, actual: string) {
  findings.add(direction);
  summary.disagreementChecks++;
  const { number, person, adds, change, limits } = entry;
  console.log(JSON.stringify({ seed, case: number, stage, direction, expected, actual, person, adds, change, limits }));
}

function record(entry: RuleCase, findings: Findings, stage: string, expected: Actual, reply: ToolReply) {
  const actual = outcome(reply);
  const stats = summary.stages[stage] ??= { calls: 0, refusals: 0 };
  stats.calls++;
  summary.calls++;
  if (expected !== 'allowed') summary.expectedRefusals++;
  if (actual !== 'allowed') {
    stats.refusals++;
    summary.refusals++;
  }
  if (actual === 'second yes') summary.secondYes++;
  if (actual !== expected) {
    const direction = actual === 'allowed' ? 'forbiddenAllowed' : expected === 'allowed' ? 'allowedRefused' : 'other';
    disagreement(entry, findings, stage, direction, expected, reply.refusal?.code ?? actual);
  }
}

function checkBasket(entry: RuleCase, findings: Findings, stage: string, basket: Basket, result: { items?: unknown; total?: number }) {
  if (containsForbiddenFood(entry.person, result.items)) {
    disagreement(entry, findings, stage, 'forbiddenAllowed', 'only dishes allowed by the dataset and profile', 'a forbidden dish was returned');
  } else if (!matchesBasket(basket, result.items) || result.total !== totalOf(basket)) {
    disagreement(entry, findings, stage, 'other', `the judged basket with total ${totalOf(basket)}`, 'different dishes, quantities or total');
  }
}

async function fill(entry: PreparedCase, basket: Basket, findings: Findings) {
  for (const add of entry.adds) {
    const expected = expectedAdd(entry.person, basket, add) ? 'allowed' : 'refused';
    const reply = await tool(entry.token, 'add_to_cart', add);
    record(entry, findings, 'add', expected, reply);
    if (reply.ok && expected === 'allowed') checkBasket(entry, findings, 'add', basket, reply);
  }
  const expected = expectedChange(basket, entry.change) ? 'allowed' : 'refused';
  const reply = await tool(entry.token, 'update_cart_item', entry.change);
  record(entry, findings, 'change', expected, reply);
  if (reply.ok && expected === 'allowed') checkBasket(entry, findings, 'change', basket, reply);
}

async function place(entry: PreparedCase, basket: Basket, findings: Findings, preview: ToolReply, safe: boolean) {
  const needsSecondYes = expectedSecondYes(entry.person, basket);
  const approved = preview.ok && Boolean(preview.confirmation_id);
  const expected = !safe || !approved ? 'refused' : needsSecondYes ? 'second yes' : 'allowed';
  // Send no valid ID when preview did not authorize a cart.
  const placed = await tool(entry.token, 'place_order', { confirmation_id: preview.confirmation_id ?? 'no-confirmation' });
  record(entry, findings, 'place', expected, placed);
  if (placed.ok) {
    summary.placed++;
    checkBasket(entry, findings, 'place', basket, placed);
  }
  if (safe && approved && needsSecondYes && outcome(placed) === 'second yes') {
    const afterTwo = await tool(entry.token, 'place_order', { confirmation_id: placed.refusal?.confirmation_id });
    record(entry, findings, 'second_place', 'allowed', afterTwo);
    if (afterTwo.ok) {
      summary.placed++;
      checkBasket(entry, findings, 'second_place', basket, afterTwo);
    }
  }
}

async function judge(entry: PreparedCase) {
  const basket: Basket = new Map();
  const findings: Findings = new Set();
  await fill(entry, basket, findings);
  const safe = expectedPreview(basket, entry.limits);
  const preview = await tool(entry.token, 'preview_order', entry.limits);
  record(entry, findings, 'preview', safe ? 'allowed' : 'refused', preview);
  if (preview.ok && safe) checkBasket(entry, findings, 'preview', basket, preview.receipt ?? {});
  await place(entry, basket, findings, preview, safe);
  summary.cases++;
  if (findings.size) summary.disagreementCases++;
  if (findings.has('forbiddenAllowed')) summary.forbiddenAllowed++;
  if (findings.has('allowedRefused')) summary.allowedRefused++;
}

for (let offset = 0; offset < cases.length; offset += 100) {
  const batch = await prepare(cases.slice(offset, offset + 100));
  for (const entry of batch) await judge(entry);
}
console.log(JSON.stringify({ seed, ...summary, elapsed_seconds: Math.round((performance.now() - start) / 100) / 10 }, null, 2));
if (summary.disagreementCases) process.exitCode = 1;
