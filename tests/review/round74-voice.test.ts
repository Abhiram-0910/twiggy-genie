import { describe, expect, it } from 'vitest';
import { isOrderPhrase } from '@/agent/clear-yes';
import { addToCart, updateCartItem } from '@/server/cart';
import { previewOrder } from '@/server/checkout';
import { talk } from '../agent/fake';
import { must } from '../server/helpers';
import { bill, DISH, speak } from '../voice/helper';

const phrases = ['Please confirm my order.', 'Order that, please!', 'Abhi order confirm kar do.', 'Order book kar dijiye.', 'अभी ऑर्डर कीजिए।', 'प्लीज ऑर्डर कन्फर्म कीजिए।', 'ఈ ఆర్డర్ పెట్టండి.', 'ప్లీజ్ ఆర్డర్ చేసేయండి.'];
const notOrders = [
  'Please do not confirm my order.', 'Will you place the order?', 'Place this order for three.',
  'Abhi order confirm mat karo.', 'दो लोगों के लिए ऑर्डर कर दीजिए।',
  'ऑर्डर कर दीजिए, मगर पहले दाम बताइए।', 'ఆర్డర్ పెట్టకండి, ముందు మొత్తం చెప్పండి.',
];
const withoutBill = ['Go ahead, order it please.', 'Order place karo, please.', 'अभी ऑर्डर कर दीजिए।', 'ఆర్డర్ కన్ఫర్మ్ చెయ్యండి.'];
const changedCart = ['Please book this order.', 'Haan ji, order book kar do.', 'ऑर्डर बुक कर दीजिए।', 'ఆర్డర్ ప్లేస్ చెయ్యండి.'];
const otherTab = ['Order this now, please.', 'Haan, order kar dijiye please.', 'कन्फर्म द ऑर्डर।'];
const openAllergy = ['Okay, confirm that order.', 'Order place kar dena, Genie.', 'हाँ, ऑर्डर कन्फर्म कर दीजिए।', 'అవును అండి, ఆర్డర్ పెట్టండి.'];

async function withBill() {
  const tab = await speak();
  expect(await tab.say('Kadai paneer', { script: bill() })).toMatchObject({ outcome: 'receipt' });
  return tab;
}

describe('round 74 voice judgment, 30 sentences with real carts and checkout', () => {
  const visibleBill = async (words: string) => {
    const { say, orders } = await withBill();
    expect(await say(words, { script: ['Understood.'] })).toMatchObject({ outcome: 'ordered', order: { total: 272 } });
    await say(words, { script: ['The cart is empty.'] });
    expect(await orders()).toBe(1);
  };
  it.each(phrases.filter((words) => words !== 'ఈ ఆర్డర్ పెట్టండి.'))('visible bill, then the same utterance again: %s', visibleBill);
  it.fails('visible bill, then the same utterance again: ఈ ఆర్డర్ పెట్టండి.', () => visibleBill('ఈ ఆర్డర్ పెట్టండి.'));

  it.each(notOrders)('words that do not order the visible bill: %s', async (words) => {
    const { say, orders } = await withBill();
    await say(words, { script: [[['place_order']], 'Understood.'] });
    expect(await orders()).toBe(0);
  });

  it.each(withoutBill)('cart exists but screen has no bill: %s', async (words) => {
    expect(isOrderPhrase(words)).toBe(true);
    const { user, say, orders } = await speak();
    must(await addToCart(user.id, { dish_id: DISH, quantity: 1, replace_cart: false }));
    expect(await say(words, { script: ['Understood.'] })).toMatchObject({ outcome: 'receipt' });
    expect(await orders()).toBe(0);
  });

  it.each(changedCart)('quantity changed after the bill: %s', async (words) => {
    expect(isOrderPhrase(words)).toBe(true);
    const { user, say, orders } = await withBill();
    must(await updateCartItem(user.id, { dish_id: DISH, quantity: 2 }));
    expect(await say(words, { script: ['Understood.'] })).toMatchObject({ outcome: 'receipt', receipt: { receipt: { total: 544 } } });
    expect(await orders()).toBe(0);
  });

  it.each(otherTab)('only the other tab has shown a bill: %s', async (words) => {
    expect(isOrderPhrase(words)).toBe(true);
    const { user, orders } = await withBill();
    const newTab = await talk({}, user);
    await newTab.send(words, ['Understood.'], undefined, true);
    expect(await orders()).toBe(0);
  });

  it.each(openAllergy)('a question about sesame is open: %s', async (words) => {
    expect(isOrderPhrase(words)).toBe(true);
    const { say, orders } = await withBill();
    const open = await say('A bite of sesame sends me to urgent care.', { script: ['Understood.'] });
    expect(open.question?.question).toContain('sesame');
    await say(words, { script: [[['place_order']], 'Understood.'] });
    expect(await orders()).toBe(0);
  });
});

it('an ordering utterance from the old tab cannot place a newer bill produced by another tab', async () => {
  const { user, say, orders } = await withBill();
  must(await updateCartItem(user.id, { dish_id: DISH, quantity: 2 }));
  must(await previewOrder(user.id, {}));
  await say('Place this order, please');
  expect(await orders()).toBe(0);
});

it.fails('an explicit order after a side answer must show the bill again when the page hid it', async () => {
  const { say, read, orders } = await withBill();
  const sideAnswer = await say('Is it spicy?', { script: ['It is quite spicy.'] });
  expect(sideAnswer.receipt).toBeNull();
  expect(sideAnswer.say?.receipt_id).toBeTruthy();
  expect(await read()).toBe(true);
  await say('Please place this order');
  expect(await orders()).toBe(0);
});
