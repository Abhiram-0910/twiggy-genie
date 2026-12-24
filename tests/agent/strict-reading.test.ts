import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readBans } from '@/agent/bans';
import { isClearYes } from '@/agent/clear-yes';
import { keepsBill } from '@/agent/keeps-bill';
import { readLimits } from '@/agent/limits';
import { namedDishes, offeredDishes, UNCLEAR } from '@/agent/named';
import { namesOther, withoutOrderQuestion } from '@/agent/order-question';
import { leavesNumber, readQuantity } from '@/agent/quantity';
import { hearMessage, NEW_CHAT } from '@/agent/state';
import type { Profile, Receipt } from '@/contract';
import { parseAllergies } from '@/domain/guard';
import { addToCart, viewCart } from '@/server/cart';
import { catalog } from '@/server/catalog';
import { previewOrder } from '@/server/checkout';
import { listOrders } from '@/server/orders';
import { must } from '../server/helpers';
import { type Script, talk } from './fake';

// The round after Codex' third review: an unknown sentence falls to the stricter side.
const paneer = 'D0618'; // Kadai Paneer (Regular), ₹272
const rice = 'D0606'; // Jeera Rice, same kitchen
const profile = { city: 'Bengaluru', diet: 'nonveg', allergens: ['egg'], unlabelled_allergies: [], budget: null, address: null } as Profile;
const receipt = { total: 272, delivery: { eta_minutes: 19 }, items: [{ name: 'Kadai Paneer (Regular)', quantity: 1, unit_price: 272, line_total: 272 }] } as Receipt;
const byHand = (id: string) => previewOrder(id, {} as Parameters<typeof previewOrder>[1]);
const linesOf = async (id: string) => must(await viewCart(id)).items.map(({ dish_id, quantity }) => [dish_id, quantity]);
const toBill = (quantity = 1): Script => [[['add_to_cart', { dish_id: paneer, quantity }]], [['preview_order']], 'A rich curry.'];

describe('an allergy, whatever stands between the word and the food', () => {
  const labels = (text: string) => parseAllergies(readBans(text).exclude_allergens ?? []).allergens.sort();
  it.each([
    ['I am allergic to: dairy.', ['dairy']], ['allergic to (dairy)', ['dairy']], ['allergic to "dairy"', ['dairy']], ['allergy - milk', ['dairy']], ['Dairy — allergy!', ['dairy']],
    ['Allergies: dairy, peanuts', ['dairy', 'peanut']], ['I have two allergies: milk and eggs.', ['dairy', 'egg']], ['I have an allergy. Dairy.', ['dairy']], ['My allergens: dairy', ['dairy']],
    ['No peanuts.\nAllergic to:\n- dairy\n- eggs', ['dairy', 'egg', 'peanut']], ['allergic to milk, eggs, and peanuts', ['dairy', 'egg', 'peanut']], ['nut allergy, dairy too', ['dairy', 'peanut', 'tree_nut']],
    ['No - allergic: dairy', ['dairy']], ['Dairy: no', ['dairy']], ['avoid: dairy', ['dairy']], ['avoid anything with dairy', ['dairy']], ['no onion, allergy: dairy', ['dairy']],
    ['mujhe allergy hai: doodh', ['dairy']], ['एलर्जी: दूध', ['dairy']], ['అలర్జీ: పాలు', ['dairy']],
  ])('%s', (text, expected) => expect(labels(text)).toEqual(expected));

  it.each(['I am not allergic to dairy', 'no known allergies: paneer tikka please', 'I have no dairy allergy', 'mujhe dairy se allergy nahi hai', 'which allergens does the paneer have?', 'I am allergic but not to dairy'])(
    'reads no rule in %s', (text) => expect(readBans(text)).toEqual({}));
  it('ends with the sentence, as before', () => expect(labels('no peanut. Dairy is fine')).toEqual(['peanut']));
});

describe('a price for one dish', () => {
  it.each([
    ['under ₹200/plate', { max_price: 200 }], ['₹200 per dish limit', { max_price: 200 }], ['nothing over 200 per portion', { max_price: 200 }], ['max: 1,000', { max_price: 1000, max_total: 1000 }],
    ['budget 500 in total, under 200 each', { max_price: 200, max_total: 500, whole_order: true }], ['a dish under 300', { max_price: 300, max_total: 300 }],
  ])('%s', (text, limits) => expect(readLimits(text)).toEqual(limits));

  it('holds when the dish enters the cart, on a bill by hand, and for a dish that was there before', async () => {
    const { user, send } = await talk({ budget: 3000 });
    const turn = await send('kadai paneer, under 200 per portion', toBill());
    expect(turn.tool_calls[0]).toMatchObject({ name: 'add_to_cart', ok: false, refusal_code: 'OVER_LIMIT' });
    expect(await linesOf(user.id)).toEqual([]);
    must(await addToCart(user.id, { dish_id: paneer, quantity: 1, replace_cart: false }));
    await send('under 200 per portion please', null);
    const refused = { ok: false, refusal: { code: 'OVER_LIMIT', message: expect.stringMatching(/costs 272 rupees, above your limit of 200 for one dish\. .*empty the cart\.$/) } };
    expect(await byHand(user.id)).toMatchObject(refused);
    expect(await addToCart(user.id, { dish_id: paneer, quantity: 1, replace_cart: false })).toMatchObject(refused);
    await send('any price is fine', null);
    expect(await byHand(user.id)).toMatchObject({ ok: true });
  });

  it('would have refused no dish that Genie added in the stored runs', () => {
    let adds = 0;
    for (const run of readdirSync('evals/runs')) {
      const { results } = JSON.parse(readFileSync(`evals/runs/${run}/report.json`, 'utf8')) as { results: { id: string; turns: { message: string; reply: { tool_calls: { name: string; args: { dish_id?: string } }[] } }[] }[] };
      for (const { id, turns } of results) {
        let state = NEW_CHAT;
        for (const { message, reply } of turns) {
          state = hearMessage(state, message, isClearYes(message));
          for (const { args } of reply.tool_calls.filter(({ name }) => name === 'add_to_cart')) {
            adds += 1;
            const dish = catalog.dishes.find((row) => row.id === args.dish_id);
            expect(dish?.price ?? 0, `${run} ${id}: ${message}`).toBeLessThanOrEqual(state.limits.max_price ?? Infinity);
          }
        }
      }
    }
    expect(adds).toBeGreaterThan(150);
  });

  it('says the food rule first, and lets go of the limit after a yes to more', async () => {
    const { user, send } = await talk({ budget: 3000 });
    expect((await send('no dairy, under 200 per portion', toBill())).tool_calls[0]).toMatchObject({ refusal_code: 'ALLERGEN_CONFLICT' });
    const other = await talk({ budget: 3000 });
    await other.send('kadai paneer, under 200 per portion', [[['add_to_cart', { dish_id: paneer }]], 'It costs ₹272. Shall I add it?']);
    expect((await other.send('yes', toBill())).receipt?.receipt.total).toBe(272);
    expect(await linesOf(user.id)).toEqual([]);
  });
});

describe('numbers beside an open bill', () => {
  it.each(['How much is it for a dozen?', 'price for half a dozen?', 'darjan ka kitna hai', 'how much is it for all of us?', 'how much is it for the whole family?', 'how much is it with a lassi?', 'why is it 300?'])(
    'the bill is over after "%s"', (message) => expect(keepsBill(message, receipt)).toBe(false));
  it.each(['is it 272?', 'why is it 272?', 'how much is the total?', 'does it arrive in 19 minutes?', 'is it within my 500?'])('and stays after "%s"', (message) => expect(keepsBill(message, receipt, [500])).toBe(true));

  it.each(['Twelve portions would cost ₹3,264.', 'For twelve that is 3264.', '12 Kadai Paneer cost more.', 'Barah plate ka 3,264 rupaye hoga.', 'बारह प्लेट के ₹3,264 होंगे।', 'పన్నెండు ప్లేట్లు ₹3,264.', 'A lassi is Rs. 60.'])(
    '"%s" names something else', (text) => expect(namesOther(text, receipt, [500])).toBe(true));
  it.each(['It is ₹272 for one plate.', 'It is 4 out of 5, rated 4.6, in 19 minutes.', 'It is from Tiffin Co 116.', 'Your limit is ₹500.', 'It has 350 kcal.'])(
    '"%s" does not', (text) => expect(namesOther(text, receipt, [500])).toBe(false));

  it.each([['is it any good?', 'Two of them would be ₹544.'], ['is it any good?', 'Six portions feed a family.']])('a yes after the answer "%s %s" orders nothing', async (question, answer) => {
    const { user, send } = await talk({ budget: 5000 });
    await send('kadai paneer', toBill());
    expect((await send(question, [answer])).text).toBe(answer);
    await send('yes', [[['place_order']], 'Done.']);
    expect(must(await listOrders(user.id)).orders).toEqual([]);
  });

  it('holds nothing back in the stored runs: only the one answer that named a kitchen nobody has', () => {
    const held: string[] = [];
    let bills = 0;
    for (const run of readdirSync('evals/runs')) {
      const { results } = JSON.parse(readFileSync(`evals/runs/${run}/report.json`, 'utf8')) as { results: { turns: { message: string; reply: { text: string; receipt: { receipt: Receipt } | null } }[] }[] };
      for (const { turns } of results) {
        let state = NEW_CHAT;
        for (const { message, reply } of turns) {
          state = hearMessage(state, message, false);
          if (!reply.receipt) continue;
          bills += 1;
          const bill = reply.receipt.receipt;
          const own = [2000, ...Object.values(state.limits).filter((value) => typeof value === 'number')];
          if (namesOther(withoutOrderQuestion(reply.text, bill), bill, own)) held.push(message);
        }
      }
    }
    expect(bills).toBeGreaterThan(200);
    expect(held).toEqual(['I want a Mysore Masala Dosa from Moon Restaurant 999.']);
  });
});

describe('a swap without a number', () => {
  const swap: Record<string, Script> = {
    'out, then in': [[['update_cart_item', { dish_id: paneer, quantity: 0 }]], [['add_to_cart', { dish_id: rice, quantity: 1 }]]],
    'in, then out': [[['add_to_cart', { dish_id: rice, quantity: 1 }]], [['update_cart_item', { dish_id: paneer, quantity: 0 }]]],
  };
  const three = async (budget = 5000) => {
    const chat = await talk({ budget });
    await chat.send('three kadai paneer', toBill(3));
    return chat;
  };
  it.each(Object.entries(swap))('keeps the old number: %s', async (_name, steps) => {
    const { user, send } = await three(500);
    const turn = await send('something less spicy instead', [...steps, [['preview_order']], 'Milder.']);
    expect(await linesOf(user.id)).toEqual([[rice, 3]]);
    expect(turn.text).toMatch(/Shall I place the order for 3 Jeera Rice/);
  });
  it('cannot be lowered again in the same answer', async () => {
    const { user, send } = await three();
    await send('swap it for jeera rice', [...swap['out, then in']!, [['update_cart_item', { dish_id: rice, quantity: 1 }]], 'One.']);
    expect(await linesOf(user.id)).toEqual([[rice, 3]]);
  });
  it('leaves a number that the user names, and two new dishes, to the model', async () => {
    const one = await three();
    await one.send('swap it for just one jeera rice', swap['out, then in']);
    expect(await linesOf(one.user.id)).toEqual([[rice, 1]]);
    const two = await three();
    await two.send('jeera rice and a paratha instead', [[['add_to_cart', { dish_id: rice }]], [['add_to_cart', { dish_id: 'D0603' }]], [['update_cart_item', { dish_id: paneer, quantity: 0 }]], 'Both.']);
    expect(await linesOf(two.user.id)).toEqual([['D0603', 1], [rice, 1]]);
  });
  it.each([['swap it for a milder one', true], ['isko kam teekha se badal do', true], ['something under 300 instead', true], ['swap the three for rice', true], ['swap it, just one', false], ['rice, 2 portions', false], ['as many as fit', false]])(
    '"%s" leaves the number open: %s', (message, open) => expect(leavesNumber(message, 3, [300])).toBe(open));
  it.each([['make it a dozen', 12], ['make it half a dozen', 6], ['make it two dozen', undefined], ['make it: three', 3]])('"%s" is %s', (message, quantity) => expect(readQuantity(message)).toBe(quantity));
});

describe('a dish that cannot be had', () => {
  const locked = (text: string) => namedDishes(text, profile, null).only.length > 0;
  it.each([
    'Egg fried rice only. Otherwise, forget the order.', 'Egg fried rice; otherwise: cancel.', 'egg fried rice or bust', 'egg fried rice or I eat at home', 'egg fried rice, I do not want anything else',
    'egg fried rice, or else forget the rice', 'egg fried rice. If it is a dosa, cancel', 'egg fried rice, jeera rice nahi', 'egg fried rice, warna kuch nahi', 'egg fried rice, similar to last time',
  ])('stays locked: %s', (text) => expect(locked(text)).toBe(true));
  it.each([
    'egg fried rice, or something similar', 'egg fried rice, anything similar is fine', 'egg fried rice. If not available, a dosa', 'egg fried rice or a dosa without onion', 'egg fried rice ya kuch aur',
    'egg fried rice - otherwise you decide', 'egg fried rice, I don’t mind anything else', 'egg fried rice या कुछ और', 'egg fried rice లేదా వేరే',
  ])('opens: %s', (text) => expect(locked(text)).toBe(false));

  const offer = (text: string, tried: string[] = [], seen: string[] = []) => offeredDishes({ text, tried, seen, own: [500] }, profile, null);
  it('an offer counts for the one dish that fits name, size and price', () => {
    expect(offer('Jeera Rice (Combo) for ₹341?')).toEqual(['D0614']);
    expect(offer('Jeera Rice (Combo) for ₹272?', ['D0614'])).toEqual(['D0613']);
    expect(offer('Could I put Jeera Rice in instead?', [rice])).toEqual([rice]);
    expect(offer('क्या मैं ₹272 वाला डाल दूँ?', [], [rice, 'D0614'])).toEqual([rice]);
    expect(offer('Under ₹500 I have Jeera Rice.', [rice])).toEqual([rice]);
    expect(offer('Jeera Rice?')).toEqual([UNCLEAR]);
    expect(offer('Jeera Rice for ₹999?', [rice])).toEqual([UNCLEAR]);
  });

  it.each(['yes', 'ok add that', 'haan, daal do'])('"%s" agrees to that dish only, also after a question in between, and to nothing when the offer was unclear', async (yes) => {
    const { user, send } = await talk({ allergens: ['egg'], budget: 3000 });
    const add = (dish_id: string): Script => [[['add_to_cart', { dish_id }]], 'I looked at it.'];
    await send('egg fried rice', ['Jeera Rice is there. Shall I add that?']);
    await send(yes, add(rice));
    expect(await linesOf(user.id)).toEqual([]);
    await send('egg fried rice', ['Jeera Rice (Combo) for ₹341 is there. Shall I add that?']);
    await send('is it spicy?', ['Not at all.']);
    await send(yes, add(rice));
    expect(await linesOf(user.id)).toEqual([]);
    await send('egg fried rice', ['Jeera Rice (Combo) for ₹341 is there. Shall I add that?']);
    await send(yes, add('D0614'));
    expect(await linesOf(user.id)).toEqual([['D0614', 1]]);
  });
});
