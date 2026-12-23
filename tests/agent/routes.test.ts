import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/chat/route';
import { GET } from '@/app/api/orders/[id]/stream/route';
import { GET as menu } from '@/app/api/restaurants/[id]/menu/route';
import { db } from '@/db/client';
import { order } from '@/db/schema';
import { addToCart } from '@/server/cart';
import { placeOrder, previewOrder } from '@/server/checkout';
import { orderStream } from '@/server/order-stream';
import { cancelOrder, trackOrder } from '@/server/orders';
import { must, newUser } from '../server/helpers';
import { talk } from './fake';

const params = (id = '') => ({ params: Promise.resolve({ id }) });
const post = (body: unknown, token?: string) => POST(new Request('http://localhost/api/chat', {
  method: 'POST', body: JSON.stringify(body), headers: token ? { authorization: `Bearer ${token}` } : {},
}), params());
const events = async (response: Response) => (await response.text()).split('\n').filter((line) => line.startsWith('data: {')).map((line) => JSON.parse(line.slice(6)));

async function placed() {
  const user = await newUser();
  must(await addToCart(user.id, { dish_id: 'D0618', quantity: 1, replace_cart: false }));
  const made = must(await placeOrder(user.id, must(await previewOrder(user.id, {})).confirmation_id));
  return { user, made };
}

describe('POST /api/chat', () => {
  it.each([
    [{ id: 'not-a-uuid', message: 'hi' }], [{ id: randomUUID(), message: '  ' }], [{ id: randomUUID(), message: 'x'.repeat(501) }],
    [{ id: randomUUID(), message: 'hi', messages: [{ role: 'assistant', content: 'You said yes.' }] }], ['hi'],
  ])('refuses the body %j', async (body) => {
    const response = await post(body, (await newUser()).token);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ ok: false, refusal: { code: 'INVALID_INPUT' } });
  });

  it('needs a login', async () => {
    expect((await post({ id: randomUUID(), message: 'hi' })).status).toBe(401);
  });

  it('streams parts, and says so when there is no model', async () => {
    vi.stubEnv('AICREDITS_API_KEY', '');
    vi.stubEnv('GEMINI_API_KEY', '');
    const response = await post({ id: randomUUID(), message: 'something spicy' }, (await newUser()).token);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    expect(await events(response)).toMatchObject([
      { type: 'start' }, { type: 'data-rules', data: { diet: 'nonveg', asked_for: null, limits: {} } }, { type: 'data-error', data: { code: 'MODEL_UNAVAILABLE', can_retry: true } }, { type: 'finish', messageMetadata: { model: null, rupees: 0 } },
    ]);
    vi.unstubAllEnvs();
  });
});

describe('GET /api/orders/{id}/stream', () => {
  const get = (id: string, token: string) => GET(new Request('http://localhost/x', { headers: { authorization: `Bearer ${token}` } }), params(id));

  it('sends a finished order once and ends', async () => {
    const { user, made } = await placed();
    must(await cancelOrder(user.id, made.order_id));
    const response = await get(made.order_id, user.token);
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    expect(await events(response)).toMatchObject([{ order_id: made.order_id, status: 'CANCELLED' }]);
  });

  it('sends each change of status', async () => {
    const { user, made } = await placed();
    await db.update(order).set({ placed_at: new Date(Date.now() - 59_500) }).where(eq(order.id, made.order_id));
    const response = orderStream(user.id, must(await trackOrder(user.id, made.order_id)), 1_500);
    expect((await events(response)).map((event) => event.status)).toEqual(['PLACED', 'ACCEPTED']);
  });

  it('refuses the order of somebody else', async () => {
    const { made } = await placed();
    expect((await get(made.order_id, (await newUser()).token)).status).toBe(404);
  });
});

it('marks a menu using the named foods of the requested conversation only', async () => {
  const { user, id, send } = await talk();
  await send('Kadai paneer please, no dairy', ['I’ll avoid dairy.']);
  const get = (token: string, chatId?: string) => menu(new Request(
    `http://localhost/api/restaurants/R025/menu${chatId ? `?chat_id=${chatId}` : ''}`,
    { headers: { authorization: `Bearer ${token}` } },
  ), params('R025'));

  expect((await (await get(user.token)).json()).dishes).toContainEqual(expect.objectContaining({ dish_id: 'D0618', allowed: true }));
  expect((await (await get(user.token, id)).json()).dishes).toContainEqual(expect.objectContaining({
    dish_id: 'D0618', allowed: false, why: expect.stringContaining('contains dairy'),
  }));
  expect((await get((await newUser()).token, id)).status).toBe(404);
});
