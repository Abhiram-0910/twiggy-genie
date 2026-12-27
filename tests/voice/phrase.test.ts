import { describe, expect, it } from 'vitest';
import { isClearYes, isOrderPhrase } from '@/agent/clear-yes';
import type { Language } from '@/agent/language';
import { addToCart, updateCartItem } from '@/server/cart';
import { spokenIn } from '@/voice/sentences';
import { YES_MS } from '@/voice/yes';
import { type Script, talk } from '../agent/fake';
import { must } from '../server/helpers';
import { bill, DISH, speak } from './helper';

/** D326: a phrase that asks for the order needs only the bill on the screen. A bare yes keeps D227, and Genie asks again instead of sending him to a button. */
const PHRASES: [Language, string][] = [
  ['English', 'Place the order'], ['English', 'yes, order it please'], ['English', 'Confirm the order.'], ['English', 'okay place my order now'],
  ['Hinglish', 'haan, order kar do'], ['Hinglish', 'order place kar do'], ['Hinglish', 'order confirm kar dijiye'],
  ['Hindi', 'ऑर्डर कर दो'], ['Hindi', 'हाँ, ऑर्डर कर दीजिए'], ['Hindi', 'ऑर्डर कन्फर्म कर दो'], ['Hindi', 'प्लेस द ऑर्डर'],
  ['Telugu', 'ఆర్డర్ చేయండి'], ['Telugu', 'అవును, ఆర్డర్ పెట్టండి'], ['Telugu', 'order cheyandi'], ['Telugu', 'ఆర్డర్ కన్ఫర్మ్ చేయండి'],
];
const BARE: [Language, string][] = [['English', 'Yes'], ['Hinglish', 'haan ji'], ['Hindi', 'हाँ'], ['Telugu', 'అవును']];
const NONE = [
  "don't place the order", 'do not order it', 'place the order for two', 'place the order for my friend', 'a dosa, and place the order', 'place the order without onion',
  'should I place the order?', 'yes', 'ok', 'go ahead', 'do it', 'order', 'order mat karo', 'order nahi karna', 'do order kar do', 'ऑर्डर मत करो', 'दो ऑर्डर कर दो', 'ఆర్డర్ చేయకండి', 'ఆర్డర్ వద్దు', 'రెండు ఆర్డర్ చేయండి',
];

describe('what counts as a phrase that asks for the order', () => {
  it.each(PHRASES)('%s: %s', (_, words) => { expect([isOrderPhrase(words), isClearYes(words)]).toEqual([true, true]); });
  it.each(NONE)('not "%s"', (words) => { expect(isOrderPhrase(words)).toBe(false); });
  it.each(['English', 'Hinglish', 'Hindi', 'Telugu'] as const)('%s: the words that Genie tells him to say are one', (language) => {
    const words = spokenIn(language).say_order.match(/“(.+?)”/)![1]!;
    expect(isOrderPhrase(words)).toBe(true);
    expect(isOrderPhrase(spokenIn(language).say_order)).toBe(false);
  });
});

async function withBill(over = {}, quantity = 1) {
  const talk = await speak(over);
  expect(await talk.say('kadai paneer', { script: bill(DISH, quantity) })).toMatchObject({ outcome: 'receipt' });
  return talk;
}

describe('a phrase beside the bill on the screen', () => {
  it.each(PHRASES)('%s, "%s": orders while Genie is still reading, and long after', async (_, words) => {
    const { say, orders } = await withBill();
    expect(await say(words)).toMatchObject({ outcome: 'ordered', order: { total: 272 } });
    expect(await orders()).toBe(1);
    // The same words twice in a row: one order.
    await say(words, { script: ['What would you like?'] });
    expect(await orders()).toBe(1);
  });
  it('more than 20 seconds after the question', async () => {
    const { say, read, change, stateOf } = await withBill();
    await read();
    await change({ aloud: { ...(await stateOf()).aloud, read_at: Date.now() - 10 * YES_MS } });
    expect(await say('Place the order')).toMatchObject({ outcome: 'ordered' });
  });
  it.each(PHRASES)('%s, "%s": the same with the microphone of the browser, cleaned or not', async (_, words) => {
    for (const heard of [words, undefined]) {
      const { say, orders } = await withBill();
      expect(await say(words, { live: undefined, heard })).toMatchObject({ outcome: 'ordered' });
      expect(await orders()).toBe(1);
    }
  });
  it.each([['Place the order.', 'yes'], ['Place the order.', ''], ['Place the order.', 'do not place the order'], ['Yes.', 'place the order for two'], ['Place the order.', 'he said place the order']])('"%s" of the model counts for nothing, he was heard to say "%s"', async (message, heard) => {
    const { say, orders } = await withBill();
    await say(message, { heard, script: ['What would you like?'] });
    expect(await orders()).toBe(0);
  });
  it.each(["don't place the order", 'place the order for two', 'a lassi too, and place the order', 'ऑर्डर मत करो', 'ఆర్డర్ చేయకండి', 'order mat karo'])('"%s" orders nothing, also when the model tries to', async (words) => {
    const { say, orders } = await withBill();
    await say(words, { script: [[['place_order']], 'Nothing is ordered.'] });
    expect(await orders()).toBe(0);
  });
  it('after the cart changed in another tab: the new bill, and the next phrase orders that', async () => {
    const { user, say, orders } = await withBill();
    must(await updateCartItem(user.id, { dish_id: DISH, quantity: 2 }));
    expect(await say('Place the order')).toMatchObject({ outcome: 'receipt', receipt: { receipt: { total: 544 } } });
    expect(await orders()).toBe(0);
    expect(await say('Place the order')).toMatchObject({ outcome: 'ordered', order: { total: 544 } });
  });
  it('beside another open question it orders nothing', async () => {
    const { say, orders } = await withBill();
    await say('how spicy is it?', { script: ['Spice 4 of 5. Do you want a lassi with it?'] });
    await say('Place the order', { script: [[['place_order']], [['preview_order']], 'Here it is.'] });
    expect(await orders()).toBe(0);
  });
  it('after a question in between the bill comes back first, also when its question was read to the end', async () => {
    const { say, orders } = await withBill();
    await say('how spicy is it?', { script: ['Spice 4 of 5.'] });
    expect(await say('Place the order')).toMatchObject({ outcome: 'receipt' });
    expect(await orders()).toBe(0);
    expect(await say('Place the order')).toMatchObject({ outcome: 'ordered' });
    const next = await withBill();
    await next.say('how spicy is it?', { script: ['Spice 4 of 5.'] });
    expect(await next.read()).toBe(true);
    expect(await next.say('Place the order')).toMatchObject({ outcome: 'receipt', order: null });
    expect(await next.say('Place the order')).toMatchObject({ outcome: 'ordered' });
  });
});

describe('without a bill on the screen', () => {
  it.each([true, undefined] as const)('the phrase shows the bill and asks, live: %s', async (live) => {
    const { user, say, orders } = await speak();
    must(await addToCart(user.id, { dish_id: DISH, quantity: 1, replace_cart: false }));
    const turn = await say('Place the order', { live, script: ['Not needed.'] });
    expect(turn).toMatchObject({ outcome: 'receipt', receipt: { receipt: { total: 272 } }, text: expect.stringMatching(/₹272\?$/) });
    expect(await orders()).toBe(0);
    expect(await say('Place the order', { live })).toMatchObject({ outcome: 'ordered' });
  });
  it('a wish and the phrase in one breath: the bill first', async () => {
    const { say, orders } = await speak();
    expect(await say('kadai paneer, and place the order', { script: [[['add_to_cart', { dish_id: DISH }]], [['preview_order']], [['place_order']], 'Here.'] })).toMatchObject({ outcome: 'receipt' });
    expect(await orders()).toBe(0);
  });
});

describe('a bare yes that does not count yet', () => {
  it.each(BARE)('%s, "%s": the question comes again each time, never a wish for a tap, and the yes after it orders', async (language, words) => {
    const { say, read, orders } = await withBill();
    for (let i = 0; i < 3; i += 1) {
      const turn = await say(words, { language });
      expect(turn).toMatchObject({ outcome: 'receipt', say: { receipt_id: turn.receipt!.receipt_id } });
      expect(turn.say!.text).toContain('1 Kadai Paneer (Regular)');
      expect(turn.say!.text).toMatch(/₹272/);
      expect(turn.say!.text).not.toMatch(/tap|नोक|दबा|నొక్క/i);
    }
    expect(await orders()).toBe(0);
    expect(await read()).toBe(true);
    expect(await say(words, { language })).toMatchObject({ outcome: 'ordered' });
  });
  it('every dish stands in the question also from three dishes on', async () => {
    const { say, read, orders } = await speak();
    const turn = await say('three dishes', { script: [...['D0618', 'D0619', 'D0620'].map((dish_id): Script[number] => [['add_to_cart', { dish_id }]]), [['preview_order']], 'Here.'] });
    const { items, total } = turn.receipt!.receipt;
    expect(items).toHaveLength(3);
    const again = await say('Yes');
    for (const { name } of items) expect(again.say!.text).toContain(`1 ${name}`);
    expect(again.say!.text).toContain(`₹${total}`);
    expect(await read()).toBe(true);
    expect(await say('Yes')).toMatchObject({ outcome: 'ordered', order: { total } });
    expect(await orders()).toBe(1);
  });
  it('with the microphone of the browser nothing was read aloud, so he is told the words that count', async () => {
    const { say, orders } = await withBill();
    expect(await say('Yes', { live: undefined })).toMatchObject({ outcome: 'receipt', text: expect.stringContaining('“place the order”') });
    expect(await orders()).toBe(0);
    expect(await say('Place the order', { live: undefined })).toMatchObject({ outcome: 'ordered' });
  });
});

describe('above the budget or 2,000 rupees', () => {
  const DEAR: [string, object, number][] = [['above the budget', { budget: 200 }, 1], ['above 2,000 rupees', {}, 8]];
  it.each(DEAR)('%s: the second question is read aloud with the words, and only the phrase answers it', async (_, over, quantity) => {
    for (const live of [true, undefined] as const) {
      const { say, orders } = await withBill(over, quantity);
      const second = await say('Place the order', { live });
      expect(second).toMatchObject({ outcome: 'second_question', text: expect.stringContaining(spokenIn('English').say_order) });
      if (live) expect(second.say!.text).toMatch(/Order it anyway\?.*“place the order”/);
      for (const words of ['Yes', 'ok', 'go ahead']) {
        const again = await say(words, { live });
        expect(again).toMatchObject({ outcome: 'second_question', text: expect.stringContaining('“place the order”') });
        if (live) expect(again.say!.text).toMatch(/Order it anyway\?.*“place the order”/);
      }
      expect(await orders()).toBe(0);
      expect(await say('Place the order', { live })).toMatchObject({ outcome: 'ordered' });
      expect(await orders()).toBe(1);
    }
  });
  it.each(PHRASES.filter((_, i) => [0, 4, 8, 12].includes(i)))('%s: "%s" twice', async (language, words) => {
    const { say, orders } = await withBill({ budget: 200 });
    expect((await say(words, { language })).say!.text).toContain(spokenIn(language).say_order);
    expect(await orders()).toBe(0);
    expect(await say(words, { language })).toMatchObject({ outcome: 'ordered' });
  });
  it('a bare yes to the bill that was read opens the second question and orders nothing', async () => {
    const { say, read, orders } = await withBill({ budget: 200 });
    await read();
    expect(await say('Yes')).toMatchObject({ outcome: 'second_question' });
    expect(await orders()).toBe(0);
  });
  it('a change after the second question starts again with a bill', async () => {
    const { user, say, orders } = await withBill({ budget: 200 });
    await say('Place the order');
    must(await updateCartItem(user.id, { dish_id: DISH, quantity: 2 }));
    expect(await say('Place the order')).toMatchObject({ outcome: 'receipt' });
    expect(await say('Place the order')).toMatchObject({ outcome: 'second_question' });
    expect(await orders()).toBe(0);
  });
  it('a typed yes answers the second question as before', async () => {
    const { say } = await withBill({ budget: 200 });
    await say('Place the order');
    expect(await say('Yes', { heard: null })).toMatchObject({ outcome: 'ordered' });
  });
});

it('a bill that the voice read wrong waits for a tap, whatever he says and however often', async () => {
  const { say, read, orders } = await withBill();
  expect(await read('1 Kadai Paneer (Regular). The total is ₹372. Shall I place the order?')).toBe(false);
  for (const words of ['Place the order', 'Yes', 'Place the order']) expect(await say(words)).toMatchObject({ outcome: 'receipt', say: { text: spokenIn('English').misread } });
  expect(await say('Place the order', { live: undefined })).toMatchObject({ outcome: 'receipt', text: spokenIn('English').misread });
  expect(await orders()).toBe(0);
});

describe('a yes orders only the bill on the screen (lead-82, A1 and A2)', () => {
  /** Two tabs of one user: a chat each, one cart. */
  async function twoTabs() {
    const first = await withBill();
    const second = await talk({}, first.user);
    return { first, second };
  }
  it.each([undefined, null, 'another-bill'])('typed or said, with %s on the screen nothing is ordered and the bill comes again', async (on_screen) => {
    for (const how of [{ heard: null }, { live: undefined }, {}]) {
      const { say, orders, read } = await withBill();
      await read();
      const turn = await say('place the order', { ...how, on_screen });
      expect(turn).toMatchObject({ outcome: 'receipt', order: null, receipt: { receipt: { total: 272 } } });
      expect(await orders()).toBe(0);
      expect(await say('place the order', how)).toMatchObject({ outcome: 'ordered' });
    }
  });
  it.each(['typed', 'said', 'tapped'])('the same request again, %s, never answers the second question', async (how) => {
    const { say, orders } = await withBill({ budget: 200 });
    const [on_screen] = [(await say('is it far?', { heard: null, on_screen: null, script: ['Near.'] })) && (await say('yes', { heard: null })).receipt!.receipt_id];
    const same = how === 'tapped' ? { heard: null, receipt_id: on_screen, on_screen } : { heard: how === 'typed' ? null : 'place the order', live: undefined, on_screen };
    expect(await say('place the order', same)).toMatchObject({ outcome: 'second_question' });
    for (let again = 0; again < 3; again += 1) await say('place the order', same);
    expect(await orders()).toBe(0);
    if (how === 'tapped') await say('yes', { heard: null });
    expect(await say('place the order', { heard: null })).toMatchObject({ outcome: 'ordered' });
    expect(await orders()).toBe(1);
  });
  it('two tabs: a yes in the one after the other has changed the cart, and the other way round', async () => {
    const { first, second } = await twoTabs();
    const other = await second.send('make it two', [[['update_cart_item', { dish_id: DISH, quantity: 2 }]], [['preview_order']], 'Two.']);
    expect(other).toMatchObject({ outcome: 'receipt', receipt: { receipt: { total: 544 } } });
    expect(await first.say('place the order')).toMatchObject({ order: null, receipt: { receipt: { total: 544 } } }); // the new bill, shown and not ordered
    expect(await first.orders()).toBe(0);
    // The bill of the second tab still stands for the same cart, and an order from one tab ends the bill of the other.
    expect(await second.send('yes', null)).toMatchObject({ outcome: 'ordered', order: { total: 544 } });
    expect((await first.say('place the order')).order).toBeNull();
    expect(await first.orders()).toBe(1);
  });
});
