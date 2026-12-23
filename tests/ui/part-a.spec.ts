import { expect, test } from '@playwright/test';
import type { Profile } from '../../src/contract';
import {
  buildBengaluruFiveResult,
  buildCartFromDish,
  buildPreviewFromCart,
  dishById,
  findCachedChromium,
} from './fixtures';

const executablePath = findCachedChromium();
if (executablePath) {
  test.use({ launchOptions: { executablePath } });
}

const GUEST_PROFILE: Profile = {
  city: 'Bengaluru',
  diet: 'nonveg',
  allergens: [],
  unlabelled_allergies: [],
  budget: 500,
  address: null,
};

const STREAM_HEADERS = {
  'content-type': 'text/event-stream',
  'cache-control': 'no-cache',
  'x-vercel-ai-ui-message-stream': 'v1',
};

function sseBody(chunks: unknown[]): string {
  return [...chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`), 'data: [DONE]\n\n'].join('');
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`Part A answer-first order, visibility without scroll, and folded proofs at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    const searchResult = buildBengaluruFiveResult();
    const dish = dishById('D0618');
    const cart = buildCartFromDish(dish, 1);
    const preview = buildPreviewFromCart(cart, false);

    await page.route('**/api/profile', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, profile: GUEST_PROFILE }) }),
    );
    await page.route('**/api/cart', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, restaurant: null, items: [], item_count: 0, total: 0 }) }),
    );
    await page.route('**/api/chat', (route) =>
      route.fulfill({
        status: 200,
        headers: STREAM_HEADERS,
        body: sseBody([
          { type: 'start', messageId: 'm-part-a' },
          {
            type: 'data-step',
            id: 's1',
            data: {
              tool: 'search_restaurants',
              says: 'Searching: veg, no peanut, spice 3+, up to ₹300, within 30 minutes',
              state: 'done',
              args: { diet: 'veg', exclude_allergens: ['peanut'], max_price: 300, max_eta_minutes: 30, min_spice: 3 },
              added: ['diet', 'exclude_allergens'],
            },
          },
          { type: 'data-search', id: 's1', data: searchResult },
          { type: 'data-step', id: 's2', data: { tool: 'add_to_cart', says: `Added ${dish.name}`, state: 'done', args: { dish_id: dish.id }, added: [] } },
          { type: 'data-cart', id: 'c1', data: cart },
          { type: 'data-step', id: 's3', data: { tool: 'preview_order', says: 'Built proof receipt', state: 'done', args: {}, added: [] } },
          { type: 'data-receipt', id: 'r1', data: { receipt_id: 'rcpt_part_a', expires_at: preview.expires_at, receipt: preview.receipt } },
          { type: 'text-start', id: 't1' },
          { type: 'text-delta', id: 't1', delta: `Found ${dish.name} for ₹${dish.price}. Check the bill and say yes to order.` },
          { type: 'text-end', id: 't1' },
          { type: 'finish', finishReason: 'stop' },
        ]),
      }),
    );

    await page.setViewportSize(viewport);
    await page.goto('/chat');
    await page.getByRole('button', { name: 'Send' }).click();

    const sentence = page.getByTestId('genie-sentence');
    const bill = page.getByRole('region', { name: 'Order proof receipt' });
    const yesBtn = page.getByRole('button', { name: /Yes, order for/ });

    await expect(sentence).toBeVisible();
    await expect(bill).toBeVisible();
    await expect(yesBtn).toBeVisible();

    // Head line shows order rules, not only the nonveg ₹500 profile
    const headline = page.getByTestId('order-rules-headline');
    await expect(headline).toContainText('Bengaluru');
    await expect(headline).toContainText('veg');
    await expect(headline).toContainText('no peanut');
    await expect(headline).toContainText('up to ₹300');
    await expect(headline).toContainText('within 30 min');

    // On a laptop nothing scrolls. A phone may move by itself, just far enough to show the checks.
    if (viewport.width > 900) expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await expect(yesBtn).toBeEnabled();
    await page.waitForTimeout(700); // the end of that movement

    const sentenceBox = await sentence.boundingBox();
    const billBox = await bill.boundingBox();
    const checksBox = await bill.getByText('Arrival', { exact: true }).boundingBox();
    const yesBox = await yesBtn.boundingBox();
    expect(sentenceBox).not.toBeNull();
    expect(billBox).not.toBeNull();
    expect(yesBox).not.toBeNull();

    // Order: Genie's sentence, then the bill below it on a phone and at its right on a laptop, and the yes button covers no check
    if (viewport.width > 900) expect(sentenceBox!.x + sentenceBox!.width).toBeLessThanOrEqual(billBox!.x + 1);
    else expect(sentenceBox!.y + sentenceBox!.height).toBeLessThanOrEqual(billBox!.y + 1);
    expect(checksBox!.y + checksBox!.height).toBeLessThanOrEqual(yesBox!.y + 1);

    // All three fit inside viewport without scrolling
    expect(sentenceBox!.y).toBeGreaterThanOrEqual(0);
    expect(yesBox!.y + yesBox!.height).toBeLessThanOrEqual(viewport.height);

    // Five ticks are always there, what they rest on opens on click
    for (const tick of ['Diet', 'Allergens', 'Kitchen', 'Price', 'Arrival']) {
      await expect(bill.getByText(tick, { exact: true })).toBeVisible();
    }
    await expect(bill.getByText(/Data behind this check:/i).first()).toBeHidden();
    await bill.getByText('5 of 5 checks passed').click();
    await expect(bill.getByText(/Data behind this check:/i).first()).toBeVisible();

    // The counts stand open on the counter. Folded below: tool steps in one line, and other dishes that fit
    const counts = page.getByRole('region', { name: 'Dishes remaining after each rule' });
    for (const count of ['500', '450', '358', '291', '98', '60', '5']) {
      await expect(counts.getByText(count, { exact: true })).toBeVisible();
    }

    await expect(page.getByText(/Added from your words: diet, exclude_allergens/i)).toBeHidden();
    await page.getByText(/3 tool steps:/i).click();
    await expect(page.getByText(/Added from your words: diet, exclude_allergens/i)).toBeVisible();

    await expect(page.getByRole('button', { name: 'Full menu (25)' })).toHaveCount(0);
    await page.getByText('4 other dishes that fit').click();
    await expect(page.getByRole('button', { name: 'Full menu (25)' }).first()).toBeVisible();
  });
}

test('Part A shows the current step while Genie is still working and guest with empty cart gets an answer without prompt', async ({ page }) => {
  await page.route('**/api/eval/token', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ token: 'tok_guest_empty' }) }),
  );
  await page.route('**/api/profile', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, profile: GUEST_PROFILE }) }),
  );
  await page.route('**/api/cart', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, restaurant: null, items: [], item_count: 0, total: 0 }) }),
  );

  await page.addInitScript(() => {
    const origFetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
      if (!url.includes('/api/chat')) return origFetch(input, init);
      const encoder = new TextEncoder();
      const first = [
        { type: 'start', messageId: 'm-live' },
        {
          type: 'data-step',
          id: 's-live',
          data: {
            tool: 'search_restaurants',
            says: 'Searching Bengaluru veg dishes under ₹300',
            state: 'running',
            args: { diet: 'veg', max_price: 300 },
            added: [],
          },
        },
      ].map((c) => `data: ${JSON.stringify(c)}\n\n`).join('');
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(encoder.encode(first));
          (window as unknown as { __finishChatStream?: () => void }).__finishChatStream = () => {
            const rest = [
              {
                type: 'data-step',
                id: 's-live',
                data: {
                  tool: 'search_restaurants',
                  says: 'Searching Bengaluru veg dishes under ₹300',
                  state: 'done',
                  args: { diet: 'veg', max_price: 300 },
                  added: [],
                },
              },
              { type: 'text-start', id: 'tl' },
              { type: 'text-delta', id: 'tl', delta: 'Ready.' },
              { type: 'text-end', id: 'tl' },
              { type: 'finish', finishReason: 'stop' },
            ].map((c) => `data: ${JSON.stringify(c)}\n\n`).join('') + 'data: [DONE]\n\n';
            controller.enqueue(encoder.encode(rest));
            controller.close();
          };
        },
      });
      return new Response(stream, {
        status: 200,
        headers: {
          'content-type': 'text/event-stream',
          'x-vercel-ai-ui-message-stream': 'v1',
        },
      });
    };
  });

  // First visit as guest -> verify running step is visible WHILE Genie works
  await page.goto('/');
  await page.getByRole('button', { name: 'Ask Genie' }).click();
  await page.waitForURL('**/chat');
  await expect(page.getByRole('status').filter({ hasText: 'Searching Bengaluru veg dishes under ₹300' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
  await page.evaluate(() => (window as unknown as { __finishChatStream?: () => void }).__finishChatStream?.());
  await expect(page.getByText('Ready.')).toBeVisible();

  // Guest comes back to home with an empty cart -> gets answer without "Replace your active session?"
  await page.goto('/');
  await page.getByRole('button', { name: 'Ask Genie' }).click();
  await page.waitForURL('**/chat');
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await page.evaluate(() => (window as unknown as { __finishChatStream?: () => void }).__finishChatStream?.());
  await expect(page.getByText('Ready.')).toBeVisible();
});
