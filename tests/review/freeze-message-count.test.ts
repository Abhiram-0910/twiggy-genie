import { expect, it } from 'vitest';
import { type Script, talk } from '../agent/fake';

const prepare: Script = [[['add_to_cart', { dish_id: 'D0618' }]], [['preview_order']], 'Shall I place it?'];
const place: Script = [[['place_order']], 'I checked the order.'];

// Run this same fixture on the earlier commit. Count submitted messages, including a correction if needed.
it.each([
  { label: 'ordinary typed yes', approval: 'yes' },
  { label: 'polite typed yes', approval: 'Yes — go ahead.' },
  { label: 'approval after checking spice', approval: 'yes', question: 'Is it very spicy?' },
])('counts the turns for $label', async ({ label, approval, question }) => {
  const { send } = await talk({ city: 'Bengaluru', diet: 'veg', budget: 1000 });
  expect((await send('Kadai Paneer, please.', prepare)).receipt?.receipt.total).toBe(272);
  let count = 1;
  if (question) {
    await send(question, ['It is 4 out of 5.']);
    count++;
  }
  let result = await send(approval, place);
  count++;
  if (!result.order) {
    expect((await send('Show the bill again.', [[['preview_order']], 'Shall I place it?'])).receipt?.receipt.total).toBe(272);
    result = await send('yes', place);
    count += 2;
  }
  expect(result.order?.total).toBe(272);
  console.info(`${label}: ${count} submitted messages`);
});
