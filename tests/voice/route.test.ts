import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { defaultBrain, single } from '@/agent/models';
import { POST as chatRoute } from '@/app/api/chat/route';
import { POST as cleanRoute } from '@/app/api/voice/clean/route';
import { POST as readRoute } from '@/app/api/voice/read/route';
import { db } from '@/db/client';
import { chatUsage } from '@/db/schema';
import { listOrders } from '@/server/orders';
import { fakeModel, type Script } from '../agent/fake';
import { must, newUser } from '../server/helpers';
import { bill } from './helper';

vi.mock(import('@/agent/models'), async (original) => ({ ...await original(), defaultBrain: vi.fn() }));
const context = { params: Promise.resolve({}) };
const post = (route: typeof chatRoute, token: string, body: object, headers: object = {}) => route(new Request('http://localhost/api', {
  method: 'POST', body: JSON.stringify(body), headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...headers },
}), context);
const plays = (script: Script | null) => vi.mocked(defaultBrain).mockReturnValue(script && single(fakeModel(script)));
type Said = { text: string; receipt_id?: string };
const sayIn = (stream: string) => stream.split('\n').filter((line) => line.includes('"type":"data-say"')).map((line) => (JSON.parse(line.slice(6)) as { data: Said }).data);
afterEach(() => vi.unstubAllEnvs());

describe('the live voice through the real routes', () => {
  it('orders: a message, the bill to read, the report, the yes', async () => {
    const user = await newUser();
    const id = randomUUID();
    const speak = async (message: string, on_screen?: string) => sayIn(await (await post(chatRoute, user.token, { id, message, on_screen, heard: message, spoken: true, live: true })).text());
    plays(bill());
    const [say] = await speak('Kadai paneer');
    expect(say).toEqual({ text: expect.stringContaining('The total is ₹272. Shall I place the order?'), receipt_id: expect.any(String) });
    const stranger = await newUser();
    expect((await post(readRoute, stranger.token, { id, receipt_id: say!.receipt_id, said: say!.text })).status).toBe(404);
    expect(await (await post(readRoute, user.token, { id, receipt_id: say!.receipt_id, said: say!.text })).json()).toEqual({ ok: true, read: true });
    plays(null);
    expect(await speak('Yes', say!.receipt_id)).toEqual([{ text: expect.stringContaining('Your order is placed') }]);
    expect(must(await listOrders(user.id)).orders).toHaveLength(1);
  });
  it('reads an error aloud, and gives a typed message nothing to read', async () => {
    const { token } = await newUser();
    plays(null);
    expect(sayIn(await (await post(chatRoute, token, { id: randomUUID(), message: 'a lassi', heard: 'a lassi', spoken: true, live: true })).text())).toEqual([{ text: expect.stringContaining('Genie cannot answer right now') }]);
    expect(sayIn(await (await post(chatRoute, token, { id: randomUUID(), message: 'a lassi' })).text())).toEqual([]);
  });
});

it('a request that the browser sends twice is answered once; the copy looks like a lost connection', async () => {
  const user = await newUser();
  const body = { id: randomUUID(), message: 'hello' };
  const number = { 'x-request-id': randomUUID() };
  plays(['Hello!']);
  const first = await post(chatRoute, user.token, body, number);
  const copy = await post(chatRoute, user.token, body, number);
  expect(await first.text()).toContain('Hello!');
  expect([copy.status, await copy.text()]).toEqual([409, '']);
  expect((await post(chatRoute, user.token, body, number)).status).toBe(409);
  expect(await db.select().from(chatUsage).where(eq(chatUsage.user_id, user.id))).toHaveLength(1);
});

it('the cleaning step is refused in Europe, and an answer that is no message leaves the words alone', async () => {
  const { token } = await newUser();
  vi.stubEnv('GEMINI_API_KEY', 'test-free');
  const real = globalThis.fetch;
  const answers = ['?', 'x'.repeat(501), 'Make it three.'];
  const asked = vi.fn();
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (!String(url).includes('googleapis')) return real(url, init);
    asked();
    return Response.json({ id: '1', object: 'chat.completion', created: 1, model: 'm', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: answers.shift() } }] });
  });
  const clean = (country: string) => post(cleanRoute, token, { heard: 'make it two no three' }, { 'x-vercel-ip-country': country }).then((response) => response.json());
  expect(await clean('FR')).toMatchObject({ refusal: { code: 'OUT_OF_AREA' } });
  expect(asked).not.toHaveBeenCalled();
  expect(await clean('IN')).toEqual({ ok: true, understood: null });
  expect(await clean('IN')).toEqual({ ok: true, understood: null });
  expect(await clean('IN')).toEqual({ ok: true, understood: 'Make it three.' });
  vi.unstubAllGlobals();
});
