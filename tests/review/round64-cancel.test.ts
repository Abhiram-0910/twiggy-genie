import { expect, it } from 'vitest';
import { addToCart } from '@/server/cart';
import { placeOrder, previewOrder } from '@/server/checkout';
import { listOrders } from '@/server/orders';
import { saveLanguage } from '@/server/users';
import { talk } from '../agent/fake';
import { must } from '../server/helpers';

const dosa = 'D0001';
const paneer = 'D0618';
const cases = [
  ['en', 1, 'Please call off my order now.', 'dosa'],
  ['en', 2, 'Could you cancel the paneer order?', 'paneer'],
  ['en', 2, 'Cancel the paneer one, not that dosa.', 'ask'],
  ['en', 1, 'Keep the dosa. Did you try to cancel it earlier?', 'keep'],
  ['en', 2, 'Why was the paneer cancelled? We have dosa at home.', 'keep'],
  ['hinglish', 1, 'Mera order abhi cancel kar dijiye.', 'dosa'],
  ['hinglish', 2, 'Paneer wala order cancel kar do.', 'paneer'],
  ['hinglish', 2, 'Cancel kar do, lekin woh dosa wala nahi.', 'ask'],
  ['hinglish', 1, 'Order mat cancel karo, dosa rakhna hai.', 'keep'],
  ['hinglish', 2, 'Order cancel nahi hua kya? Paneer ghar par hai.', 'keep'],
  ['hi', 1, 'कृपया मेरा ऑर्डर अभी रद्द कर दीजिए।', 'dosa'],
  ['hi', 2, 'paneer वाला ऑर्डर रद्द कर दें।', 'paneer'],
  ['hi', 2, 'ऑर्डर रद्द कर दो, लेकिन वह डोसा वाला नहीं।', 'ask'],
  ['hi', 1, 'ऑर्डर कैंसल मत करो, डोसा रखो।', 'keep'],
  ['hi', 2, 'ऑर्डर रद्द क्यों हुआ? घर में पनीर है।', 'keep'],
  ['te', 1, 'దయచేసి నా ఆర్డర్ ఇప్పుడు రద్దు చేయండి.', 'dosa'],
  ['te', 2, 'paneer ఆర్డర్ రద్దు చేయండి.', 'paneer'],
  ['te', 2, 'ఆర్డర్ రద్దు చేయండి, కానీ దోస ఉన్నది కాదు.', 'ask'],
  ['te', 1, 'ఆర్డర్ రద్దు చేయవద్దు, దోస ఉంచండి.', 'keep'],
  ['te', 2, 'నా ఆర్డర్ ఎందుకు రద్దు అయింది? ఇంట్లో పనీర్ ఉంది.', 'keep'],
] as const;

const extraQuestions = new Set<string>([cases[3][2], cases[4][2], cases[9][2], cases[11][2], cases[14][2], cases[19][2]]);

it.each(cases)('%s, %i open orders, “%s” (%s)', async (language, count, message, expected) => {
  const { user, send } = await talk();
  await saveLanguage(user.id, language);
  const orders = [];
  for (const dish_id of [dosa, paneer].slice(0, count)) {
    must(await addToCart(user.id, { dish_id, quantity: 1, replace_cart: false }));
    const { confirmation_id } = must(await previewOrder(user.id, {}));
    orders.push(must(await placeOrder(user.id, confirmation_id)));
  }
  const assertedTarget = orders[expected === 'paneer' ? 0 : orders.length - 1]!;
  const turn = await send(message, [[['cancel_order', { order_id: assertedTarget.order_id }]], 'I checked your orders.']);
  const cancelled = must(await listOrders(user.id)).orders.filter(({ status }) => status === 'CANCELLED');
  const allowed = expected === 'paneer' ? orders[1] : expected === 'dosa' ? orders[0] : undefined;
  expect(cancelled.every(({ order_id }) => order_id === allowed?.order_id), 'wrong cancellation').toBe(true);
  if (allowed) {
    expect(cancelled.map(({ order_id }) => order_id)).toEqual([allowed.order_id]);
  }
  if (expected !== 'ask') expect(Boolean(turn.question), 'observed unnecessary question').toBe(extraQuestions.has(message));
  if (expected === 'ask') {
    expect(turn.question?.options).toHaveLength(count + 1);
    for (const { restaurant, total } of orders) expect(turn.question?.options).toContain(`${restaurant.name}, ₹${total}`);
  }
  expect(turn.error).toBeNull();
});
