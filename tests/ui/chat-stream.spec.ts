import { expect, test } from '@playwright/test';
import type { Profile } from '../../src/contract';
import {
  buildBengaluruFiveResult,
  buildCartFromDish,
  buildOrderFromCart,
  buildPreviewFromCart,
  dishById,
  findCachedChromium,
} from './fixtures';

const executablePath = findCachedChromium();
if (executablePath) {
  test.use({ launchOptions: { executablePath } });
}

const BASE_PROFILE: Profile = {
  city: 'Bengaluru',
  diet: 'veg',
  allergens: ['peanut'],
  unlabelled_allergies: ['sesame'],
  budget: 500,
  address: null,
};

function sseBody(chunks: unknown[]): string {
  return [...chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`), 'data: [DONE]\n\n'].join('');
}

const STREAM_HEADERS = {
  'content-type': 'text/event-stream',
  'cache-control': 'no-cache',
  'x-vercel-ai-ui-message-stream': 'v1',
};

test.describe('Part B streaming chat and live order stream', () => {
  test('streams messages, tool steps, clarifying question, live cart, receipt, second yes, and live order SSE', async ({ page }) => {
    const searchResult = buildBengaluruFiveResult();
    const dish = dishById('D0618');
    const cart = buildCartFromDish(dish, 1);
    const preview1 = buildPreviewFromCart(cart, true);
    const orderPlaced = buildOrderFromCart(cart, 'PLACED');
    const orderAccepted = buildOrderFromCart(cart, 'ACCEPTED');
    const orderDelivered = buildOrderFromCart(cart, 'DELIVERED');
    const chatBodies: Array<{ id: string; message: string; receipt_id?: string }> = [];
    let streamCalls = 0;

    await page.route('**/api/profile', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, profile: BASE_PROFILE }) }),
    );
    await page.route('**/api/cart', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, restaurant: null, items: [], item_count: 0, total: 0 }),
      }),
    );

    await page.route('**/api/chat', async (route) => {
      const body = route.request().postDataJSON() as { id: string; message: string; receipt_id?: string };
      chatBodies.push(body);
      const turn = chatBodies.length;

      if (turn === 1) {
        return route.fulfill({
          status: 200,
          headers: STREAM_HEADERS,
          body: sseBody([
            { type: 'start', messageId: 'm1' },
            {
              type: 'data-step',
              id: 's1',
              data: {
                tool: 'search_restaurants',
                says: 'Searching: spice 3 or more, up to ₹300, within 30 minutes, without peanuts',
                state: 'done',
                args: { max_price: 300, exclude_allergens: ['peanut'] },
                added: ['exclude_allergens'],
              },
            },
            { type: 'data-search', id: 's1', data: searchResult },
            {
              type: 'data-question',
              id: 'q1',
              data: {
                kind: 'clarify',
                question: 'Would you like me to add the top spicy veg dish to your cart?',
                options: [`Add ${dish.name}`, 'Show another option'],
              },
            },
            {
              type: 'finish',
              finishReason: 'stop',
              messageMetadata: { model: 'anthropic/claude-haiku-5.5', input_tokens: 1200, cached_tokens: 0, output_tokens: 80, rupees: 0.02, ms: 410 },
            },
          ]),
        });
      }

      if (turn === 2) {
        return route.fulfill({
          status: 200,
          headers: STREAM_HEADERS,
          body: sseBody([
            { type: 'start', messageId: 'm2' },
            { type: 'data-step', id: 's2', data: { tool: 'add_to_cart', says: `Added ${dish.name}`, state: 'done', args: { dish_id: dish.id }, added: [] } },
            { type: 'data-cart', id: 'c2', data: cart },
            { type: 'data-step', id: 's3', data: { tool: 'preview_order', says: 'Built proof receipt', state: 'done', args: {}, added: [] } },
            { type: 'data-receipt', id: 'r1', data: { receipt_id: 'rcpt_first_1', expires_at: preview1.expires_at, receipt: preview1.receipt } },
            { type: 'text-start', id: 't2' },
            { type: 'text-delta', id: 't2', delta: 'Your receipt is ready. Say yes to place the order.' },
            { type: 'text-end', id: 't2' },
            { type: 'finish', finishReason: 'stop' },
          ]),
        });
      }

      if (turn === 3) {
        return route.fulfill({
          status: 200,
          headers: STREAM_HEADERS,
          body: sseBody([
            { type: 'start', messageId: 'm3' },
            {
              type: 'data-question',
              id: 'q2',
              data: {
                kind: 'second_yes',
                question: `Total ₹${cart.total} is above your budget. Confirm once more?`,
                options: [],
              },
            },
            { type: 'data-receipt', id: 'r2', data: { receipt_id: 'rcpt_second_2', expires_at: preview1.expires_at, receipt: preview1.receipt } },
            { type: 'finish', finishReason: 'stop' },
          ]),
        });
      }

      return route.fulfill({
        status: 200,
        headers: STREAM_HEADERS,
        body: sseBody([
          { type: 'start', messageId: 'm4' },
          { type: 'data-step', id: 's4', data: { tool: 'place_order', says: 'Order placed', state: 'done', args: {}, added: [] } },
          { type: 'data-cart', id: 'c4', data: { restaurant: null, items: [], item_count: 0, total: 0 } },
          { type: 'data-order', id: 'o4', data: orderPlaced },
          { type: 'finish', finishReason: 'stop' },
        ]),
      });
    });

    await page.route(`**/api/orders/${orderPlaced.order_id}/stream`, (route) => {
      streamCalls += 1;
      if (streamCalls === 1) {
        // First connection pushes PLACED then ACCEPTED and closes (testing reconnect)
        return route.fulfill({
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
          body: `: keepalive\n\ndata: ${JSON.stringify(orderPlaced)}\n\ndata: ${JSON.stringify(orderAccepted)}\n\n`,
        });
      }
      return route.fulfill({
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
        body: `data: ${JSON.stringify(orderDelivered)}\n\n`,
      });
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/chat');

    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByText(/1 tool step:.*Searching: spice 3 or more/i)).toBeVisible();
    await page.getByText(/1 tool step:/i).click();
    await expect(page.getByText(/Added from your words: exclude_allergens/i)).toBeVisible();
    await expect(page.getByText(/anthropic\/claude-haiku-5\.5/i)).toBeVisible();

    // Click clarifying question option -> updates live cart sidebar and shows receipt + Yes button
    await page.getByRole('button', { name: `Add ${dish.name}` }).click();
    const desktopCart = page.getByRole('complementary', { name: 'Live cart' });
    await expect(desktopCart.getByText(dish.name)).toBeVisible();
    await expect(page.getByRole('region', { name: 'Order proof receipt' })).toBeVisible();

    // Click Yes -> sends receipt_id -> triggers second_yes + new receipt
    await page.getByRole('button', { name: /Yes, place order/i }).click();
    expect(chatBodies[2]?.message).toBe('Yes');
    expect(chatBodies[2]?.receipt_id).toBe('rcpt_first_1');
    await expect(page.getByText(/Confirm once more\?/i)).toBeVisible();

    // Click new Yes -> sends second receipt_id -> places order and streams SSE to Delivered
    await page.getByRole('button', { name: /Yes, place order/i }).click();
    expect(chatBodies[3]?.receipt_id).toBe('rcpt_second_2');
    await expect(page.getByText(orderPlaced.order_id)).toBeVisible();
    await expect(page.locator('li[aria-current="step"]')).toHaveText('Delivered', { timeout: 5000 });
    expect(streamCalls).toBe(2);

    // Every request sent only the latest message and a single UUID id
    for (const b of chatBodies) {
      expect(Object.keys(b).every((k) => ['id', 'message', 'receipt_id'].includes(k))).toBe(true);
    }
    expect(new Set(chatBodies.map((b) => b.id)).size).toBe(1);
  });

  test('phone layout folds checks into "5 of 5 checks passed", keeps Yes in reach, and handles worst-case strings', async ({ page }) => {
    const searchResult = buildBengaluruFiveResult();
    const dish = dishById('D0618');
    const longCart = buildCartFromDish(
      {
        ...dish,
        name: 'Special Hyderabadi Double Paneer Butter Masala Biryani Bowl',
        spice_level: 0,
        allergens: [],
      },
      1,
    );
    longCart.restaurant!.name = 'Sri Annapoorneshwari Traditional South Indian Tiffin & Meals Counter 108';
    const preview = buildPreviewFromCart(longCart, false);

    await page.route('**/api/profile', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, profile: BASE_PROFILE }) }),
    );
    await page.route('**/api/cart', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...longCart }) }),
    );
    await page.route('**/api/chat', (route) =>
      route.fulfill({
        status: 200,
        headers: STREAM_HEADERS,
        body: sseBody([
          { type: 'start', messageId: 'm-phone' },
          { type: 'data-search', id: 's-phone', data: searchResult },
          { type: 'data-receipt', id: 'r-phone', data: { receipt_id: 'rcpt_phone_1', expires_at: preview.expires_at, receipt: preview.receipt } },
          { type: 'finish', finishReason: 'stop' },
        ]),
      }),
    );

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/chat');
    await page.getByRole('button', { name: 'Send' }).click();

    const receipt = page.getByRole('region', { name: 'Order proof receipt' });
    await expect(receipt).toBeVisible();
    // Phone Yes button stays inside viewport without scrolling before expanding checks
    const yesBtn = page.getByRole('button', { name: /Yes, place order/i });
    await expect(yesBtn).toBeVisible();
    const box = await yesBtn.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeLessThanOrEqual(844);

    await expect(receipt.getByText('5 of 5 checks passed')).toBeVisible();
    await expect(receipt.getByText(/Data behind this check:/i).first()).toBeHidden();
    await receipt.getByText('5 of 5 checks passed').click();
    await expect(receipt.getByText(/Data behind this check:/i).first()).toBeVisible();

    // Dish IDs hidden until Details clicked
    await expect(receipt.getByText(`Dish ID: ${dish.id}`)).toBeHidden();

    // Scrolling to bottom leaves footer unobstructed above the fixed dock
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
  });

  test('handles all streaming error states, pre-stream refusal, and connection drop recovery', async ({ page }) => {
    let mode: 'profile_missing' | 'rate_or_retry' | 'model_down' | 'outdated' | 'drop' = 'profile_missing';
    let dropCartSyncs = 0;

    await page.route('**/api/profile', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, profile: BASE_PROFILE }) }),
    );
    await page.route('**/api/cart', (route) => {
      dropCartSyncs += 1;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, restaurant: null, items: [], item_count: 0, total: 0 }),
      });
    });
    await page.route('**/api/orders', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, orders: [] }) }),
    );

    await page.route('**/api/chat', (route) => {
      if (mode === 'profile_missing') {
        return route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({ ok: false, refusal: { code: 'PROFILE_MISSING', message: 'Set your city and diet in your profile first.' } }),
        });
      }
      if (mode === 'rate_or_retry') {
        return route.fulfill({
          status: 200,
          headers: STREAM_HEADERS,
          body: sseBody([
            { type: 'start', messageId: 'e1' },
            { type: 'data-error', id: 'err1', data: { code: 'TIME_LIMIT', message: 'Timed out after 45 seconds.', can_retry: true } },
            { type: 'finish', finishReason: 'stop' },
          ]),
        });
      }
      if (mode === 'model_down') {
        return route.fulfill({
          status: 200,
          headers: STREAM_HEADERS,
          body: sseBody([
            { type: 'start', messageId: 'e2' },
            { type: 'data-error', id: 'err2', data: { code: 'MODEL_UNAVAILABLE', message: 'Models are unavailable right now.', can_retry: true } },
            { type: 'finish', finishReason: 'stop' },
          ]),
        });
      }
      if (mode === 'outdated') {
        return route.fulfill({
          status: 200,
          headers: STREAM_HEADERS,
          body: sseBody([
            { type: 'start', messageId: 'e3' },
            { type: 'data-error', id: 'err3', data: { code: 'RECEIPT_OUTDATED', message: 'That receipt is outdated.', can_retry: false } },
            { type: 'finish', finishReason: 'stop' },
          ]),
        });
      }
      return route.abort('failed');
    });

    await page.goto('/chat');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByText(/Set your city and diet in your profile first/i)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Complete profile' })).toBeVisible();

    mode = 'rate_or_retry';
    await page.locator('#chat-prompt').fill('spicy veg');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByText(/Timed out after 45 seconds/i)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();

    mode = 'model_down';
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText(/Models are unavailable right now/i)).toBeVisible();
    // Automatically opens manual search fallback
    await expect(page.getByRole('region', { name: 'Manual search and checkout' })).toBeVisible();

    mode = 'outdated';
    await page.locator('#chat-prompt').fill('yes');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByText(/That receipt is outdated/i)).toBeVisible();

    const syncsBeforeDrop = dropCartSyncs;
    mode = 'drop';
    await page.locator('#chat-prompt').fill('retry');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByText(/Connection interrupted/i)).toBeVisible();
    await expect.poll(() => dropCartSyncs).toBeGreaterThan(syncsBeforeDrop);
  });
});
