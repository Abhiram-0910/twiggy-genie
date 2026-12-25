import { createUIMessageStream, createUIMessageStreamResponse } from 'ai';
import { expect, test, type Page } from '@playwright/test';
import { answerIn } from '@/agent/answer';
import { single } from '@/agent/models';
import { type GenieMessage, chatInputSchema } from '@/contract';
import { orderProgress } from '@/domain/status';
import { loadProfile } from '@/server/users';
import { listOrders } from '@/server/orders';
import { fakeModel, type Script } from '../agent/fake';
import { must, newUser } from '../server/helpers';

const request = "order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian";
const dish = 'D2114';

async function submit(page: Page, message: string) {
  await page.locator('textarea').fill(message);
  await page.locator('.say form button[type=submit]').click();
}

async function checkOrderInBrowser(page: Page, lateEvent: boolean) {
  const user = await newUser({ city: 'Bengaluru' });
  const profile = (await loadProfile(user.id))!;
  const scripts: (Script | null)[] = [
    [[['search_restaurants', { min_spice: 3 }]], [['add_to_cart', { dish_id: dish }]], [['preview_order']], 'Mysore Masala Dosa is on the bill.'],
    [[['update_cart_item', { dish_id: dish, quantity: 2 }]], [['preview_order']], 'I updated the quantities.'],
    null,
  ];
  const sent: string[] = [];
  const deliver = Promise.withResolvers<void>();
  await page.route('**/api/orders/*/stream', async (route) => {
    await deliver.promise;
    const [placed] = must(await listOrders(user.id)).orders;
    const placedAt = new Date(placed!.placed_at);
    const afterFourMinutes = new Date(placedAt.getTime() + 240_000);
    return route.fulfill({
      contentType: 'text/event-stream',
      body: `data: ${JSON.stringify({ ...placed, ...orderProgress(placedAt, null, afterFourMinutes) })}\n\n`
        + (lateEvent ? `data: ${JSON.stringify(placed)}\n\n` : ''),
    });
  });

  // The built site creates a real local guest. Only its chat request goes to this test's
  // PGlite user, so the same agent can run with a scripted model and empty provider keys.
  await page.route('**/api/chat', async (route) => {
    const input = chatInputSchema.parse(route.request().postDataJSON());
    sent.push(input.message);
    const script = scripts.shift();
    const turn = await answerIn({
      userId: user.id, profile, input, brain: script ? single(fakeModel(script, 'scripted-browser')) : null,
    });
    if (!turn.ok) throw new Error(JSON.stringify(turn));
    const response = createUIMessageStreamResponse({
      stream: createUIMessageStream<GenieMessage>({
        async execute({ writer }) {
          writer.write({ type: 'start', messageId: crypto.randomUUID() });
          const result = await turn.play((part) => writer.write(part));
          writer.write({ type: 'finish', messageMetadata: result.usage });
        },
      }),
    });
    return route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
  });

  await page.goto('/order');
  await expect(page.getByRole('heading', { name: 'What do you want to eat?' })).toBeVisible();
  for (const city of ['Bengaluru', 'Chennai', 'Delhi', 'Hyderabad', 'Mumbai', 'Pune']) {
    await expect(page.getByRole('button', { name: new RegExp(`^${city} `) })).toBeVisible();
  }
  await page.getByRole('button', { name: /^Bengaluru / }).click();
  await expect(page.getByRole('button', { name: /^Bengaluru / })).toBeHidden();

  await submit(page, request);
  const trace = page.getByRole('button', { name: /dishes checked, 5 fit/ });
  await expect(trace).toBeVisible();
  await trace.click();
  await expect(page.locator('.steps li').first()).toBeVisible();
  await expect(page.locator('.steps')).not.toContainText(/(?:Bearer\s|(?:twg|conf)_[A-Za-z0-9_-]{12})/);
  await expect(page.getByRole('button', { name: 'Yes, order for ₹272' })).toBeEnabled();

  await submit(page, 'make it two');
  await expect(page.getByRole('button', { name: 'Yes, order for ₹544' })).toBeEnabled();
  await expect(page.locator('.it')).toContainText(/Shall I place the order for 2 Mysore Masala Dosa.*₹544/);
  expect(must(await listOrders(user.id)).orders).toEqual([]);

  try {
    await submit(page, 'yes');
    await expect(page.locator('.word')).toHaveAttribute('aria-label', 'Placed');
  } finally {
    deliver.resolve();
  }
  expect(sent).toEqual([request, 'make it two', 'yes']);
  expect(must(await listOrders(user.id)).orders).toMatchObject([
    { status: 'PLACED', total: 544, items: [{ dish_id: dish, quantity: 2, unit_price: 272 }] },
  ]);
  if (lateEvent) test.fail(true, 'Site handoff: a late stream event can roll the visible status backward.');
  await expect(page.locator('.word')).toHaveAttribute('aria-label', 'Delivered');
}

test('follows the four README steps in the built browser UI with the current agent and a scripted model', ({ page }) => checkOrderInBrowser(page, false));
test('keeps Delivered when an older Placed event arrives late', ({ page }) => checkOrderInBrowser(page, true));
