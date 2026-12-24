import { expect, it } from 'vitest';
import { billInTill } from '@/components/lib/till-state';
import { catalog } from '@/server/catalog';
import { reviewUser } from './local-api';

const shownBill = (preview: Parameters<typeof billInTill>[0]['preview'], cart: Parameters<typeof billInTill>[0]['cart']) =>
  billInTill({ preview, cart, messages: [], isBusy: false, nowMs: Date.now(), editedId: null });

// Open, STATE.md bugs: the server refuses this yes, the page shows the bill until then.
it.fails('removes approval when a refreshed cart is now empty', async () => {
  const request = await reviewUser();
  const dish_id = 'D0618';
  const first = await request('/api/cart', 'POST', { dish_id, quantity: 1 });
  const preview = await request('/api/orders/preview', 'POST', {});
  expect(preview.status).toBe(200);
  expect(shownBill(preview.body, first.body).bill).not.toBeNull();

  const empty = await request('/api/cart', 'PATCH', { dish_id, quantity: 0 });
  expect(empty.body).toMatchObject({ ok: true, items: [], total: 0 });
  expect(shownBill(preview.body, empty.body)).toEqual({ bill: null, gone: 'changed' });
});

// Open, STATE.md bugs: the server refuses this yes, the page shows the bill until then.
it.fails('removes approval when a different catalogue ID has the same dish name and quantity', async () => {
  const request = await reviewUser();
  const menu = catalog.dishes.filter(({ restaurant_id }) => restaurant_id === 'R001');
  const original = menu.find((dish) => menu.some((other) => other.id !== dish.id && other.name === dish.name && other.price !== dish.price))!;
  const replacement = menu.find((other) => other.id !== original.id && other.name === original.name && other.price !== original.price)!;
  const first = await request('/api/cart', 'POST', { dish_id: original.id, quantity: 1 });
  const preview = await request('/api/orders/preview', 'POST', {});
  expect(preview.status).toBe(200);
  expect(shownBill(preview.body, first.body).bill).not.toBeNull();

  expect((await request('/api/cart', 'PATCH', { dish_id: original.id, quantity: 0 })).status).toBe(200);
  const changed = await request('/api/cart', 'POST', { dish_id: replacement.id, quantity: 1 });
  expect(changed.body.items).toMatchObject([{ dish_id: replacement.id, quantity: 1, name: original.name }]);
  expect(shownBill(preview.body, changed.body)).toEqual({ bill: null, gone: 'changed' });
});
