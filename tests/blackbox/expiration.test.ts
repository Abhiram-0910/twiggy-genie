import { setTimeout as delay } from 'node:timers/promises';
import { expect, it } from 'vitest';
import { call, openClient, refused, success } from './client';

const TEN_MINUTES = 10 * 60_000;
const quickRun = process.env.BLACKBOX_QUICK === '1';

it.skipIf(quickRun)('refuses an expired confirmation without creating an order or clearing the cart', async () => {
  const { client } = await openClient();
  try {
    await success(client, 'add_to_cart', { dish_id: 'D0001' });
    const startedAt = Date.now();
    const preview = await success(client, 'preview_order');
    const expiresAt = Date.parse(preview.expires_at);
    const remaining = expiresAt - Date.now();
    expect(remaining).toBeGreaterThan(TEN_MINUTES - 30_000);
    expect(expiresAt - startedAt).toBeLessThan(TEN_MINUTES + 30_000);
    await delay(Math.max(0, remaining) + 1000);
    refused(await call(client, 'place_order', { confirmation_id: preview.confirmation_id }), 'CONFIRMATION_EXPIRED');
    refused(await call(client, 'track_order'), 'NOT_FOUND');
    expect((await success(client, 'view_cart')).item_count).toBe(1);
  } finally {
    await client.close();
  }
}, TEN_MINUTES + 90_000);
