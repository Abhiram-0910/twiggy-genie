import { performance } from 'node:perf_hooks';
import { expect, it } from 'vitest';
import { isClearYes } from '@/agent/clear-yes';
import { MAX_MESSAGE_CHARS } from '@/contract';
import { viewCart } from '@/server/cart';
import { talk, type Script } from '../agent/fake';
import { must } from '../server/helpers';

const dish_id = 'D0618';
const bill: Script = [
  [['add_to_cart', { dish_id, quantity: 3 }]],
  [['preview_order']],
  'Here is your bill.',
];

it.each([
  'yes but make it two', 'ok cancel', 'yes?',
  'haan, but no peanuts', 'haan?',
  'हाँ, लेकिन दो कर दो', 'हाँ?',
  'అవును, కానీ వద్దు', 'అవును?',
])('keeps the order unplaced for "%s" beside an active receipt', async (message) => {
  const { user, send } = await talk({ budget: 1500 });
  expect((await send('Kadai Paneer, please.', bill)).receipt).toBeTruthy();
  const answer = await send(message, [[['place_order']], 'Nothing has been ordered.']);
  expect(answer.order).toBeNull();
  expect(must(await viewCart(user.id)).item_count).toBe(3);
});

it.each(['Yes, please!', 'Haan ji!', 'जी हाँ।', 'అవును అండి!', '👍🏽'])('accepts a clear receipt approval in ordinary usage: %s', async (yes) => {
  const { send } = await talk({ budget: 1500 });
  expect((await send('Kadai Paneer, please.', bill)).receipt).toBeTruthy();
  expect((await send(yes, null)).order?.total).toBe(816);
});

it('accepts an unambiguous localized approval with ordinary punctuation', () => {
  expect(isClearYes('हाँ जी।')).toBe(true);
});
// Open, STATE.md bugs: costs one more message.
it.fails('accepts an approval with a dash', () => {
  expect(isClearYes('Yes — go ahead.')).toBe(true);
});

it('handles a 500-character approval candidate with overlapping phrases and a rejected final word', () => {
  const ambiguity = 'haan ji '.repeat(Math.floor((MAX_MESSAGE_CHARS - 1) / 'haan ji '.length));
  const message = `${ambiguity}${' '.repeat(MAX_MESSAGE_CHARS - ambiguity.length - 1)}x`;
  expect(message).toHaveLength(MAX_MESSAGE_CHARS);
  const times = Array.from({ length: 100 }, () => {
    const start = performance.now();
    expect(isClearYes(message)).toBe(false);
    return performance.now() - start;
  });
  times.sort((a, b) => a - b);
  console.info(`500-character repeated Hinglish, 100 checks: median ${times[49]!.toFixed(3)} ms, p95 ${times[94]!.toFixed(3)} ms, max ${times[99]!.toFixed(3)} ms`);
  expect(times[94]).toBeLessThan(25);
});

it('treats a yes beside a streamed dessert question as the answer to that question', async () => {
  const { user, send } = await talk({ budget: 1500 });
  const asked = await send('Kadai Paneer, please.', [...bill.slice(0, 2), 'Would you like me to add a dessert too?']);
  expect(asked.receipt?.receipt.total).toBe(816);
  expect(asked.text).toMatch(/add a dessert too\?/);
  const answer = await send('yes', ['I can look for dessert.']);
  expect.soft(answer.order?.total).toBeUndefined();
  expect(must(await viewCart(user.id)).item_count).toBe(3);
});

it('keeps the old quantity when repricing a dish that is removed and re-added in the next answer', async () => {
  const { user, send } = await talk({ budget: 500 });
  expect((await send('Kadai Paneer, please.', bill)).receipt?.receipt.second_question.needed).toBe(true);
  await send('Explain why this costs so much. Keep the same quantity.', [
    [['update_cart_item', { dish_id, quantity: 0 }]],
    [['add_to_cart', { dish_id, quantity: 1 }]],
    [['preview_order']],
    'Here is your receipt.',
  ]);
  expect(must(await viewCart(user.id)).item_count).toBe(3);
});

it('honors a reduction phrased as taking one off after previewing an over-budget cart', async () => {
  const { user, send } = await talk({ budget: 500 });
  await send('Kadai Paneer, please.', bill);
  await send('Take one off, please.', [
    [['preview_order']],
    [['update_cart_item', { dish_id, quantity: 2 }]],
    [['preview_order']],
    'Here is your receipt.',
  ]);
  expect(must(await viewCart(user.id)).item_count).toBe(2);
});

it('keeps the closing sentence aligned with a stricter preview that was refused', async () => {
  const { send } = await talk({ budget: 1500 });
  const turn = await send('Kadai Paneer, please. My ceiling for this is 200 rupees.', [
    [['add_to_cart', { dish_id, quantity: 1 }]],
    [['preview_order']],
    [['preview_order', { max_total: 200 }]],
    '',
  ]);
  expect(turn.tool_calls.at(-1)).toMatchObject({ name: 'preview_order', ok: false, refusal_code: 'OVER_LIMIT' });
  expect.soft(turn.receipt?.receipt.total).toBeUndefined();
  expect.soft(turn.text).not.toMatch(/say yes.*place/i);
  expect((await send('Yes', null)).order?.total).toBeUndefined();
});

it('asks just once when the user leaves a vague food choice to Genie', async () => {
  const { send, parts } = await talk({ budget: 1500 });
  expect((await send('Order something nice.', null)).question?.question).toBe('What do you feel like eating?');
  const turn = await send('You choose.', [
    ({ prompt }) => {
      expect(JSON.stringify(prompt)).toContain('user_leaves_the_choice_to_you');
      return [['add_to_cart', { dish_id, quantity: 1 }]];
    },
    [['preview_order']],
    '',
  ]);
  expect(parts.filter(({ type }) => type === 'data-question')).toHaveLength(0);
  expect(turn.receipt?.receipt.total).toBe(272);
});

// Open, STATE.md bugs: the tool to ask is gone, the prose of the model is not stopped.
it.fails('does not ask a second preference question in model prose after the user delegates the choice', async () => {
  const { send } = await talk({ budget: 1500 });
  expect((await send('Order something nice.', null)).question?.kind).toBe('clarify');
  const turn = await send('You choose.', ['What cuisine would you prefer?']);
  expect(turn.outcome).not.toBe('question');
});
