import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { defaultBrain, single, withSpare } from '@/agent/models';
import { POST } from '@/app/api/chat/route';
import { db } from '@/db/client';
import { chat } from '@/db/schema';
import { listOrders } from '@/server/orders';
import { fakeModel, type Script } from '../agent/fake';
import { must, newUser } from '../server/helpers';

vi.mock(import('@/agent/models'), async (original) => ({ ...await original(), defaultBrain: vi.fn() }));

const DISH = 'D0618';
const findReceipt = (payload: string): string => {
  const part = payload.split('\n').find((line) => line.includes('"type":"data-receipt"'));
  if (!part) throw new Error('Expected a receipt in the SSE stream');
  return (JSON.parse(part.slice('data: '.length)) as { data: { receipt_id: string } }).data.receipt_id;
};

const post = (token: string, body: object) => POST(new Request('http://localhost/api/chat', {
  method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  body: JSON.stringify(body),
}), { params: Promise.resolve({}) });

function script(steps: Script) {
  const model = fakeModel(steps);
  vi.mocked(defaultBrain).mockReturnValue(single(model));
  return model;
}

async function start(budget = 2_000) {
  const user = await newUser({ budget });
  const id = randomUUID();
  const model = script([[['add_to_cart', { dish_id: DISH }]], [['preview_order']], 'Here is your receipt.']);
  const stream = await (await post(user.token, { id, message: 'One Kadai Paneer please' })).text();
  return { user, id, model, stream, receipt_id: findReceipt(stream) };
}

beforeEach(() => vi.mocked(defaultBrain).mockReset().mockReturnValue(null));
afterEach(() => vi.restoreAllMocks());

describe('chat request and receipt boundaries', () => {
  it.each([
    ['501 characters', { message: 'x'.repeat(501) }],
    ['client conversation state', { messages: [], state: {} }],
  ])('rejects %s before writing a chat or invoking a model', async (_label, body) => {
    const user = await newUser();
    const id = randomUUID();
    const response = await post(user.token, { id, message: 'Hello', ...body });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ refusal: { code: 'INVALID_INPUT' } });
    expect(defaultBrain).not.toHaveBeenCalled();
    expect(await db.select().from(chat).where(eq(chat.id, id))).toHaveLength(0);
  });

  it('keeps a chat private to its owner', async () => {
    const { user, id, receipt_id, model } = await start();
    const other = await newUser();
    const response = await post(other.token, { id, message: 'Hello' });
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ refusal: { code: 'NOT_FOUND' } });
    expect(model.doStreamCalls).toHaveLength(3);
    expect(must(await listOrders(other.id)).orders).toHaveLength(0);
    const owner = await post(user.token, { id, message: 'yes', receipt_id });
    expect(await owner.text()).toContain('"type":"data-order"');
    expect(must(await listOrders(user.id)).orders).toHaveLength(1);
  });

  it('requires the receipt to belong to the chat in the second tab', async () => {
    const { user, id, receipt_id } = await start();
    const otherTab = await post(user.token, { id: randomUUID(), message: 'yes', receipt_id });
    expect(await otherTab.text()).toContain('RECEIPT_OUTDATED');
    expect(must(await listOrders(user.id)).orders).toHaveLength(0);
    expect(await (await post(user.token, { id, message: 'yes', receipt_id })).text()).toContain('"type":"data-order"');
  });

  it('emits just one order for simultaneous approvals on the same receipt', async () => {
    const { user, id, receipt_id } = await start();
    const approve = async () => (await post(user.token, { id, message: 'yes', receipt_id })).text();
    const streams = await Promise.all([approve(), approve()]);
    expect(streams.filter((stream) => stream.includes('"type":"data-order"'))).toHaveLength(1);
    expect(streams.some((stream) => /CHAT_BUSY|RECEIPT_OUTDATED/.test(stream))).toBe(true);
    expect(must(await listOrders(user.id)).orders).toHaveLength(1);
  });

  it('retires the active receipt when the chat asks an unrelated yes/no question', async () => {
    const { user, id } = await start();
    script([[['ask_user', { question: 'Would you like to see vegetarian options?' }]]]);
    const response = await post(user.token, { id, message: 'What else is available?' });
    const stream = await response.text();
    expect(stream).toContain('"type":"data-question"');
    const [row] = await db.select({ state: chat.state }).from(chat).where(eq(chat.id, id));
    expect(row?.state.asked).toBe(true);
    expect(row?.state.just_shown).toBe(false);
    expect(row?.state.receipt === null).toBe(true);
  });

  it('keeps the bearer and checkout confirmation out of the stream, provider prompt and console', async () => {
    const consoleCalls = (['error', 'warn', 'info', 'log'] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => undefined));
    const { user, id, model, stream, receipt_id } = await start(100);
    const readConfirmation = async () => {
      const [stored] = await db.select({ state: chat.state }).from(chat).where(eq(chat.id, id));
      const confirmation = stored?.state.receipt?.confirmation_id;
      if (!confirmation) throw new Error('Expected a checkout confirmation in server state');
      return confirmation;
    };
    const first = await readConfirmation();
    const secondPreview = await (await post(user.token, { id, message: 'yes', receipt_id })).text();
    expect(secondPreview).toContain('"kind":"second_yes"');
    const second = await readConfirmation();
    expect(second === first).toBe(false);
    const placed = await (await post(user.token, { id, message: 'yes', receipt_id: findReceipt(secondPreview) })).text();
    expect(placed).toContain('"type":"data-order"');
    const observed = JSON.stringify([stream, secondPreview, placed, model.doStreamCalls, ...consoleCalls.map((spy) => spy.mock.calls)]);
    expect(observed.includes(user.token) || observed.includes(first) || observed.includes(second) || /conf_|twg_/.test(observed)).toBe(false);
  });

  it('keeps raw provider error text out of the stream and server logs', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const marker = 'review private provider diagnostic';
    vi.mocked(defaultBrain).mockReturnValue(withSpare(
      fakeModel([new Error(marker)]),
      fakeModel(['Which meal would you like?'], 'gemini-3.5-flash-lite'),
    ));
    const user = await newUser();
    const stream = await (await post(user.token, { id: randomUUID(), message: 'Hello' })).text();
    expect(stream).toContain('Which meal would you like?');
    expect(stream.includes(marker)).toBe(false);
    expect(JSON.stringify(log.mock.calls).includes(marker)).toBe(false);
  });
});
