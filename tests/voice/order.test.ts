import { expect, describe, it } from 'vitest';
import { sentencesIn } from '@/agent/sentences';
import { updateCartItem } from '@/server/cart';
import { spokenIn } from '@/voice/sentences';
import { YES_MS } from '@/voice/yes';
import { must } from '../server/helpers';
import { bill, DISH, speak } from './helper';

/** A bill for 272 rupees that was read aloud to its end. */
async function atTheQuestion(over = {}) {
  const talk = await speak(over);
  const turn = await talk.say('I want kadai paneer', { script: bill() });
  expect(turn.say).toEqual({ text: expect.stringMatching(/^I took the best rated one\. 1 Kadai Paneer \(Regular\) from .+, there in about \d+ minutes\. The total is ₹272\. Shall I place the order\?$/), receipt_id: turn.receipt!.receipt_id });
  return talk;
}

describe('a spoken yes orders when all four conditions hold', () => {
  it.each(['Yes', 'yes, place the order', 'haan, order kar do', 'हाँ, ऑर्डर कर दो', 'అవును, ఆర్డర్ చేయండి'])('%s', async (words) => {
    const { say, read, orders } = await atTheQuestion();
    expect(await read()).toBe(true);
    const turn = await say(words);
    expect(turn).toMatchObject({ outcome: 'ordered', order: { total: 272 } });
    expect(turn.say!.receipt_id).toBeUndefined();
    expect(await orders()).toBe(1);
    // Once and never again: the bill is gone.
    await say(words, { script: ['What would you like?'] });
    expect(await orders()).toBe(1);
  });
  it('and with the transcript that the voice model writes', async () => {
    const { say, read, orders, stateOf } = await atTheQuestion();
    expect(await read((await stateOf()).aloud!.text.replace('₹272', '272 rupees'))).toBe(true);
    await say('Yes, place the order.', { heard: 'Place the order.' });
    expect(await orders()).toBe(1);
  });
});

describe('condition 1: the newest bill, unchanged, and no other question open', () => {
  it('a cart that changed after the reading: nothing is ordered, and the new bill comes', async () => {
    const { user, say, read, orders } = await atTheQuestion();
    await read();
    must(await updateCartItem(user.id, { dish_id: DISH, quantity: 2 }));
    const turn = await say('Yes');
    // Dish, kitchen and time by name, not only the number.
    expect(turn).toMatchObject({ outcome: 'receipt', receipt: { receipt: { total: 544 } }, say: { text: expect.stringMatching(/2 Kadai Paneer \(Regular\) from .+ minutes\. The total is ₹544\. Shall I place the order\?$/) } });
    expect(await orders()).toBe(0);
    // The new bill has to be read as well.
    expect(await say('Yes')).toMatchObject({ outcome: 'receipt' });
    expect(await orders()).toBe(0);
  });
  it('another question stands open: the yes belongs to that one', async () => {
    const { say, read, orders } = await atTheQuestion();
    await read();
    await say('how spicy is it?', { script: ['Spice 4 of 5. Do you want a lassi with it?'] });
    await read();
    const turn = await say('Yes', { script: [[['place_order']], 'I will add one.'] });
    expect(turn.tool_calls).toMatchObject([{ name: 'place_order', refusal_code: 'CONFIRMATION_INVALID' }]);
    expect(await orders()).toBe(0);
  });
  it('the report names an older bill', async () => {
    const { say, read, orders } = await atTheQuestion();
    expect(await read(undefined, 'rcp_other')).toBe(false);
    await say('Yes');
    expect(await orders()).toBe(0);
  });
});

describe('condition 2: read aloud, right and to its end', () => {
  it('never reported, because he interrupted it: asks once more, and orders on the next yes when that was read', async () => {
    const { say, read, orders } = await atTheQuestion();
    expect(await say('Yes')).toMatchObject({ outcome: 'receipt', say: { text: expect.stringMatching(/^Let me ask once more, to be sure\. Shall I place the order for 1 Kadai Paneer \(Regular\), ₹272\?$/) } });
    expect(await orders()).toBe(0);
    expect(await read()).toBe(true);
    expect(await say('Yes')).toMatchObject({ outcome: 'ordered' });
  });
  // D292: a bill that was read wrong is over for the voice.
  it.each([
    ['another total', '1 Kadai Paneer (Regular). The total is ₹372. Shall I place the order?'],
    ['the total and a second sum', '1 Kadai Paneer (Regular). The total is ₹272, was ₹350. Shall I place the order?'],
    ['no total', '1 Kadai Paneer (Regular). Shall I place the order?'],
    ['another dish', '1 Paneer Butter Masala (Regular). The total is ₹272. Shall I place the order?'],
    ['no dish', 'The total is ₹272. Shall I place the order?'],
    ['another number', '2 Kadai Paneer (Regular). The total is ₹272. Shall I place the order?'],
    ['another size', '1 Kadai Paneer (Large). The total is ₹272. Shall I place the order?'],
    ['no question', '1 Kadai Paneer (Regular). The total is ₹272.'],
    ['nothing', ''],
  ])('%s: Genie says so, and only a tap orders', async (_, said) => {
    const { say, read, orders } = await atTheQuestion();
    expect(await read(said)).toBe(false);
    const told = await say('Yes');
    expect(told).toMatchObject({ outcome: 'receipt', say: { text: spokenIn('English').misread } });
    expect(told.say!.receipt_id).toBeUndefined();
    await read();
    await say('Yes');
    expect(await orders()).toBe(0);
  });
});

describe('condition 3: a total within the budget and 2,000 rupees. D326: above it the second question comes aloud, and no bare yes answers it', () => {
  it.each([['above the budget', { budget: 200 }, 1], ['above 2,000 rupees', {}, 8]])('%s: the second question', async (_, over, quantity) => {
    const { say, read, orders, stateOf } = await speak(over);
    await say('kadai paneer', { script: bill(DISH, quantity) });
    expect(await read()).toBe(true);
    const turn = await say('Yes');
    expect(turn).toMatchObject({ outcome: 'second_question', say: { text: expect.stringContaining(spokenIn('English').say_order) } });
    expect(turn.say!.receipt_id).toBeUndefined();
    expect((await stateOf()).receipt).not.toBeNull();
    await say('Yes');
    expect(await orders()).toBe(0);
  });
});

describe('condition 4: all of what was heard is a clear yes, in time', () => {
  it.each(['yes whatever you know', 'Yeah, he said so on the phone', '', 'mm hmm', 'yes?'])('unclear, "%s": the question again each time (D326), and it never orders', async (heard) => {
    const { say, read, orders } = await atTheQuestion();
    await read();
    expect((await say('Yes.', { heard })).say!.text).toContain('once more');
    await read();
    expect((await say('Yes.', { heard })).say!.text).toContain('once more');
    expect(await orders()).toBe(0);
    expect(await read()).toBe(true);
    expect(await say('Yes')).toMatchObject({ outcome: 'ordered' });
  });
  it('"yes, but make it two" is a change', async () => {
    const { say, read, orders } = await atTheQuestion();
    await read();
    const turn = await say('Make it two.', { heard: 'Yes, but make it two.', script: [[['update_cart_item', { dish_id: DISH, quantity: 2 }]], [['preview_order']], 'Two now.'] });
    expect(turn).toMatchObject({ outcome: 'receipt', receipt: { receipt: { total: 544 } } });
    expect(await orders()).toBe(0);
  });
  it('"yes, but no peanuts", cleaned to "Yes": the rule holds and the bill is over', async () => {
    const { say, read, orders } = await atTheQuestion();
    await read();
    const turn = await say('Yes.', { heard: 'Yes, but no peanuts.', script: [[['preview_order']], 'Checked again.'] });
    expect(turn.tool_calls[0]!.args).toMatchObject({ exclude_allergens: ['peanut'] });
    expect(turn.say!.text).toMatch(/^I also heard no peanut, and I keep to that\. /);
    expect(await orders()).toBe(0);
  });
  it('21 seconds after the question', async () => {
    const { say, read, orders, change, stateOf } = await atTheQuestion();
    await read();
    await change({ aloud: { ...(await stateOf()).aloud, read_at: Date.now() - YES_MS - 1000 } });
    expect((await say('Yes')).say!.text).toContain('once more');
    expect(await orders()).toBe(0);
  });
  it('the reading cannot be reported a second time to win time', async () => {
    const { read, stateOf } = await atTheQuestion();
    await read();
    const { read_at } = (await stateOf()).aloud!;
    expect(await read()).toBe(false);
    expect((await stateOf()).aloud!.read_at).toBe(read_at);
  });
});

it('a bill from a typed message was never read aloud, so a spoken yes to it asks first', async () => {
  const { say, orders, read } = await speak();
  expect((await say('kadai paneer', { heard: null, script: bill() })).say).toBeUndefined();
  expect(await read()).toBe(false);
  expect(await say('Yes')).toMatchObject({ outcome: 'receipt', say: { text: expect.stringContaining('once more') } });
  await read();
  expect(await say('Yes')).toMatchObject({ outcome: 'ordered', text: sentencesIn('English').placed });
  expect(await orders()).toBe(1);
});

it('the way without the live voice: the rules of both texts hold, and a bare yes to a bill that nobody read orders nothing', async () => {
  const { say, read, orders } = await speak();
  await say('kadai paneer', { live: undefined, script: bill() });
  expect(await read()).toBe(false);
  const turn = await say('Yes', { live: undefined });
  expect(turn).toMatchObject({ outcome: 'receipt', text: expect.stringContaining('tap') });
  expect(turn.say).toBeUndefined();
  const next = await say('Something spicy', { heard: 'something spicy no peanuts', live: undefined, script: [[['search_restaurants', {}]], 'Here.'] });
  expect(next.tool_calls[0]!.args).toMatchObject({ exclude_allergens: ['peanut'] });
  expect(await orders()).toBe(0);
});
