import { randomUUID } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { defaultBrain, single } from '@/agent/models';
import { POST as chat } from '@/app/api/chat/route';
import { POST as read } from '@/app/api/voice/read/route';
import { POST as voiceSession } from '@/app/api/voice/session/route';
import { updateCartItem } from '@/server/cart';
import { listOrders } from '@/server/orders';
import { readRight } from '@/voice/yes';
import { fakeModel } from '../agent/fake';
import { must, newUser } from '../server/helpers';
import { bill, DISH } from '../voice/helper';

vi.mock(import('@/agent/models'), async (original) => ({ ...await original(), defaultBrain: vi.fn() }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function post(handler: typeof chat, path: string, token?: string, body: object = {}) {
  return handler(new Request(`http://localhost/api/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  }), { params: Promise.resolve({}) });
}

const spoken = (id: string, message: string, heard = message) => ({ id, message, heard, spoken: true, live: true });

async function start(budget: number | null) {
  const user = await newUser({ budget });
  const id = randomUUID();
  vi.mocked(defaultBrain).mockReturnValue(single(fakeModel(bill())));
  const stream = await (await post(chat, 'chat', user.token, spoken(id, 'Kadai paneer'))).text();
  vi.mocked(defaultBrain).mockReturnValue(null);
  const frame = stream.split('\n').find((line) => line.includes('"type":"data-say"') && line.includes('"receipt_id"'));
  if (!frame) throw new Error('The server never issued a bill to read');
  const say: { text: string; receipt_id: string } = JSON.parse(frame.slice('data: '.length)).data;
  const report = (chatId = id, token = user.token, said = say.text) => post(read, 'voice/read', token, { id: chatId, receipt_id: say.receipt_id, said });
  const yes = async (heard = 'Yes') => (await post(chat, 'chat', user.token, { ...spoken(id, 'Yes', heard), on_screen: say.receipt_id })).text();
  const orders = async () => must(await listOrders(user.id)).orders;
  return { user, id, report, yes, orders };
}

const pairs = [
  ['cart changed', 'read missing'],
  ['cart changed', 'over budget'],
  ['cart changed', 'late yes'],
  ['read missing', 'over budget'],
  ['wrong total', 'unclear yes'],
  ['over budget', 'late yes'],
] as const;

it.each(pairs)('refuses spoken checkout with %s and %s', async (first, second) => {
  const fails = [first, second];
  const order = await start(fails.includes('over budget') ? 200 : null);
  if (fails.includes('wrong total')) expect(await (await order.report(undefined, undefined, 'The total is ₹372.')).json()).toEqual({ ok: true, read: false });
  else if (!fails.includes('read missing')) expect(await (await order.report()).json()).toEqual({ ok: true, read: true });
  if (fails.includes('cart changed')) must(await updateCartItem(order.user.id, { dish_id: DISH, quantity: 2 }));
  if (fails.includes('late yes')) vi.setSystemTime(Date.now() + 21_000);
  expect(await order.yes(fails.includes('unclear yes') ? 'My friend said yes earlier' : 'Yes')).not.toContain('"type":"data-order"');
  expect(await order.orders()).toEqual([]);
});

it('keeps a reading report in the original chat under the original account', async () => {
  const order = await start(null);
  const other = await newUser();
  vi.mocked(defaultBrain).mockReturnValue(single(fakeModel(['What would you like?'])));
  const otherChat = randomUUID();
  await (await post(chat, 'chat', order.user.token, { id: otherChat, message: 'Hello' })).text();
  vi.mocked(defaultBrain).mockReturnValue(null);
  expect(await (await order.report(otherChat)).json()).toEqual({ ok: true, read: false });
  expect((await order.report(order.id, other.token)).status).toBe(404);
  expect(await order.yes()).not.toContain('"type":"data-order"');
  expect(await order.orders()).toEqual([]);
});

it('persists one order when two spoken approvals reach the server together', async () => {
  const order = await start(null);
  expect(await (await order.report()).json()).toEqual({ ok: true, read: true });
  const answers = await Promise.all([order.yes(), order.yes()]);
  expect(answers.filter((answer) => answer.includes('"type":"data-order"'))).toHaveLength(1);
  expect(await order.orders()).toHaveLength(1);
});

it('requires the spoken closing question as well as the correct price in the transcript', () => {
  const text = 'One Kadai Paneer. The total is ₹272. Shall I place the order?';
  const aloud = { receipt_id: 'bill', text, read_at: null, missed: 0 };
  expect(readRight(text, aloud, 272)).toBe(true);
  expect(readRight(text.slice(0, text.lastIndexOf(' Shall')), aloud, 272)).toBe(false);
});

it('issues the same fixed session configuration for a signed-in guest and returns only the ephemeral credential', async () => {
  const { token } = await newUser();
  vi.stubEnv('GEMINI_API_KEY', 'unit-fixture-provider-value');
  const provider = vi.fn(async (_url: string, _init: RequestInit) => Response.json({
    name: 'auth_tokens/ephemeral-fixture', systemInstruction: 'provider metadata',
  }));
  vi.stubGlobal('fetch', provider);
  expect((await post(voiceSession, 'voice/session')).status).toBe(401);
  expect(provider).not.toHaveBeenCalled();
  const response = await post(voiceSession, 'voice/session', token, { systemInstruction: 'client preference' });
  expect(await response.json()).toEqual({ ok: true, token: 'auth_tokens/ephemeral-fixture', model: 'gemini-4-live' });
  const setup = JSON.parse(String(provider.mock.calls[0]?.[1].body));
  expect(setup.uses).toBe(1);
  expect(JSON.stringify(setup)).not.toContain('client preference');
});
