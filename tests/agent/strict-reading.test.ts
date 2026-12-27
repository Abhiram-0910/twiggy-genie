import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readBans } from '@/agent/bans';
import { holdsYes, isClearYes } from '@/agent/clear-yes';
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
const receipt = { total: 272, restaurant: { name: 'Sweet Corner 85' }, delivery: { eta_minutes: 19 }, items: [{ name: 'Kadai Paneer (Regular)', quantity: 1, unit_price: 272, line_total: 272 }] } as Receipt;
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

  // The last three stand in the run of 27 December on fcbdfea: Genie named a cheaper listing or the 90 seconds beside the bill, so a typed yes was asked for again (D379).
  it('holds back only these answers of the stored runs: a kitchen nobody has, and three that name a second price or number', () => {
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
    expect(held).toEqual(['I want a Mysore Masala Dosa from Moon Restaurant 999.', 'jain food, gluten free', 'Swap it for a mild Rava Upma from the same restaurant.', 'yes']);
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

describe('what the code review of this round found', () => {
  const labels = (text: string) => parseAllergies(readBans(text).exclude_allergens ?? []).allergens.sort();
  it.each([
    'allergic to dairy,\neggs', 'allergic to dairy and\neggs', 'allergic to dairy\nand eggs', 'Allergic to dairy\n- eggs', 'Allergic to:\n1. dairy\n2. eggs', 'I am allergic to dairy.\nEggs.',
    'Be careful with dairy and eggs please, I have allergies', 'Dairy and eggs make me sick. It is an allergy.',
  ])('keeps every food of the list: %j', (text) => expect(labels(text)).toEqual(['dairy', 'egg']));
  it.each(['I like paneer. My allergies are in my profile', 'Do you know my allergies? I want paneer', 'eggs please, respect my allergies'])('bans no food that is wished for: %s', (text) => expect(readBans(text)).toEqual({}));
  it('a wish after ", and" is no part of the list, the last food of a longer list is', () => {
    expect(labels('no peanuts, and paneer.')).toEqual(['peanut']);
    expect(labels('no milk, eggs, and peanuts.')).toEqual(['dairy', 'egg', 'peanut']);
  });
  it('reads a limit over two lines', () => expect(readLimits('budget\n300')).toMatchObject({ max_total: 300 }));

  it.each(['remove the paneer and add a lassi', 'forget that, just a single dosa please', 'forget that, get me an idli'])('"%s" means one', (message) => expect(leavesNumber(message, 3, [])).toBe(false));
  it.each(['swap it for a dosa', 'a milder one please', 'a bit less spicy please', 'I want a less spicy dish instead'])('"%s" keeps the number', (message) => expect(leavesNumber(message, 3, [])).toBe(true));
  it.each(['make it twenty five', 'make it twenty-four', 'make it thirty'])('"%s" is more than we sell, not twenty', (message) => expect(readQuantity(message)).toBeUndefined());
  it('twenty stays twenty', () => expect(readQuantity('make it twenty')).toBe(20));

  it.each(["no thanks, it's ok, get me something spicy", 'nahi ji, kuch teekha dikhao', 'ok but something else'])('"%s" is no yes to an offer', (message) => expect(holdsYes(message)).toBe(false));
  it.each(['ok add that', 'no problem, yes add it', 'haan daal do', 'yes, not too spicy please'])('"%s" is one', (message) => expect(holdsYes(message)).toBe(true));

  it.each(['How much is it for 30?', 'how much is it for 19?'])('a time is no number of portions: %s', (message) => expect(keepsBill(message, receipt, [30, 300])).toBe(false));
  it('and the answer is read the same way', () => expect(namesOther('30 portions are possible.', receipt, [30, 300])).toBe(true));

  it('an offer at exactly the limit of the user is clear', () => {
    const offer = (text: string, own: number[]) => offeredDishes({ text, tried: [], seen: [], own }, profile, null);
    expect(offer('Jeera Rice (Combo) for ₹272?', [272])).toEqual(['D0613']);
    expect(offer('Under ₹341 I have Jeera Rice (Combo) for ₹272.', [341])).toEqual(['D0613']);
  });

  it('a swap survives a first replacement that did not work out', async () => {
    const out = (dish_id: string): Script => [[['update_cart_item', { dish_id, quantity: 0 }]]];
    const into = (dish_id: string): Script => [[['add_to_cart', { dish_id, quantity: 1 }]]];
    for (const steps of [[...out(paneer), ...into(rice), ...out(rice), ...into('D0613')], [...into(rice), ...out(rice), ...out(paneer), ...into('D0613')]]) {
      const { user, send } = await talk({ budget: 5000 });
      await send('three kadai paneer', toBill(3));
      const turn = await send('swap it for something mild', [...steps, 'Milder.']);
      expect(turn.tool_calls.every(({ ok }) => ok)).toBe(true);
      expect(await linesOf(user.id)).toEqual([['D0613', 3]]);
    }
  });

  it('shows no bill that the yes would refuse: a dearer dish was added by hand after the limit', async () => {
    const { user, send } = await talk({ budget: 3000 });
    await send('under 300 per portion please', ['Fine.']);
    must(await addToCart(user.id, { dish_id: 'D0603', quantity: 1, replace_cart: false })); // ₹409
    const turn = await send('add jeera rice', [[['add_to_cart', { dish_id: rice }]], [['preview_order']], 'It is too dear.']);
    expect(turn.receipt).toBeNull();
    expect(turn.tool_calls.at(-1)).toMatchObject({ name: 'preview_order', refusal_code: 'OVER_LIMIT' });
  });

  it('a kitchen written in other letters is no price (seen with Gemini, 24 Dec)', () => {
    const answer = 'మీరు కోరిన మైసూర్ మసాలా దోసను స్వీట్ కార్నర్ 85 నుండి కార్ట్‌కు జోడించాను.';
    expect(namesOther(answer, receipt, [])).toBe(false);
    expect(namesOther(`${answer} లస్సీ ₹85.`, receipt, [])).toBe(true);
    expect(offeredDishes({ text: 'స్వీట్ కార్నర్ 85 నుండి ₹272', tried: [rice], seen: [], own: [] }, profile, null)).toEqual([rice]);
    expect(offeredDishes({ text: 'స్వీట్ కార్నర్ 85 నుండి', tried: [rice], seen: [], own: [] }, profile, null)).toEqual([rice]);
  });
});

describe('the rules behind the findings of the fourth review', () => {
  const labels = (text: string) => parseAllergies(readBans(text).exclude_allergens ?? []).allergens.sort();
  it.each([
    'I am allergic to eggs plus dairy', 'allergic to eggs along with dairy', 'allergic to eggs, and just as badly to dairy', 'allergic to eggs but also dairy', 'allergic to eggs and very strongly dairy',
    'egg allergy plus dairy', 'eggs as well as dairy allergy', 'allergic to eggs, dairy as well', 'I am allergic to eggs together with dairy',
  ])('every food of the allergy counts: %s', (text) => expect(labels(text)).toEqual(['dairy', 'egg']));
  it.each([
    'kadai paneer for a friend with a peanut allergy', 'allergic to peanuts, 2 kadai paneer', 'I am allergic to peanuts so one kadai paneer', 'allergic to peanuts and want paneer',
    'allergic to peanuts but paneer is fine', 'peanut allergy, one paneer dish please',
  ])('the dish that is wished for does not: %s', (text) => expect(labels(text)).toEqual(['peanut']));

  it.each([
    ['At most ₹500 total and under ₹600 per serving', { max_price: 500, max_total: 500, whole_order: true }], ['under 600 per serving, 500 max in total', { max_price: 500, max_total: 500, whole_order: true }],
    ['budget 500, per dish under 200', { max_price: 200, max_total: 500, whole_order: true }], ['max 500 total under 200 each', { max_price: 200, max_total: 500, whole_order: true }],
    ['under 200, per portion', { max_price: 200 }], ['per portion at most 200', { max_price: 200 }], ['under 200 each, in total three portions', { max_price: 200, whole_order: true }],
    ['under 200 per portion and under 500', { max_price: 200, max_total: 500 }],
  ])('each price keeps its own words: %s', (text, limits) => expect(readLimits(text)).toEqual(limits));

  it.each(['I set the cart to one serving.', 'The quantity is now 1.', 'I changed the quantity to one.', 'One plate is enough.', 'एक प्लेट कर दी है।'])('another number than on the bill for three: %s', (text) => {
    const three = { ...receipt, total: 816, items: [{ ...receipt.items[0]!, quantity: 3, line_total: 816 }] };
    expect(namesOther(text, three, [])).toBe(true);
    expect(namesOther('Three plates, ₹272 each, ₹816 in all. The quantity is 3.', three, [])).toBe(false);
  });
});

describe('what the code review of the fourth repairs found', () => {
  const labels = (text: string) => parseAllergies(readBans(text).exclude_allergens ?? []).allergens.sort();
  it.each([
    'allergic to peanuts and craving paneer', 'I am allergic to peanuts and would have paneer', 'allergic to peanuts and my friend is having fish', 'allergic to peanuts and looking for paneer',
    'allergic to peanuts and in the mood for paneer', 'allergic to peanuts, 2 naan plus paneer', 'allergic to peanuts, one dosa plus paneer tikka', 'allergic to peanuts, change it to paneer',
    'allergic to peanuts, biryani plus paneer', 'allergic to peanuts, give me naan, plus paneer', 'peanut allergy plus biryani with paneer',
  ])('a wish beside an allergy stays a wish: %s', (text) => expect(labels(text)).toEqual(['peanut']));
  it.each([
    'egg allergy along with dairy', 'egg allergy together with dairy', 'egg allergy, plus a severe dairy one', 'allergic to eggs and things like milk', 'allergic to eggs, also to dairy',
    'allergic to eggs but I love spicy food, also to dairy', 'allergic to eggs and very badly to milk', 'allergic to eggs and one more: dairy',
  ])('and no allergy is lost: %s', (text) => expect(labels(text)).toEqual(['dairy', 'egg']));
  it('the new joining words hold for allergies alone', () => {
    expect(readBans('I want paneer along with gluten free naan').exclude_allergens).toEqual(['gluten']);
    expect(readBans('biryani without onion plus egg').exclude_allergens).toEqual(['onion']);
    expect(readBans('avoid milk as well as eggs').exclude_allergens).toEqual(['milk', 'egg']);
    expect(readBans("I can't eat peanuts as well as milk").exclude_allergens).toEqual(['peanuts', 'milk']);
    expect(readBans('not allergic to eggs plus dairy').exclude_allergens).toBeUndefined();
  });

  it.each([
    ['under 200 within 30 minutes per plate', { max_price: 200, max_eta_minutes: 30 }], ['under 200 per portion total 500 max', { max_price: 200, max_total: 500, whole_order: true }],
    ['budget 500 limit 200 each', { max_price: 200, max_total: 500, whole_order: true }], ['budget 200 per dish, 500 total', { max_price: 200, max_total: 500, whole_order: true }],
    ['at most 500 in total, each under 600', { max_price: 500, max_total: 500, whole_order: true }],
    ['under रु. 200', { max_price: 200, max_total: 200 }], ['200 रु. से कम', { max_price: 200, max_total: 200 }], ['budget रु. 500', { max_price: 500, max_total: 500, whole_order: true }],
    ['under రూ. 200', { max_price: 200, max_total: 200 }], ['200 రూ. లోపు', { max_price: 200, max_total: 200 }],
    ['300 rupees max 30 minutes', { max_price: 300, max_total: 300, max_eta_minutes: 30 }], ['dosa for 300 rs max 2 plates', { max_price: 300, max_total: 300 }], ['200 per plate max 2 plates', { max_price: 200 }],
    ['under 200 each and under 600 calories', { max_price: 200 }], ['under 200 per plate and under 500 kcal', { max_price: 200 }],
    ['lassi under 100 and dosa under 200 per plate', { max_price: 100 }], ['starters under 200 and mains under 300 each', { max_price: 200 }],
  ])('a limit keeps its meaning: %s', (text, limits) => expect(readLimits(text)).toEqual(limits));

  const three = { ...receipt, total: 816, items: [{ ...receipt.items[0]!, quantity: 3, line_total: 816 }] };
  it.each([
    'I changed the quantity from three to one.', 'The quantity has been changed to one.', 'I updated your cart to just 1.', 'Quantity: 1', 'I set it to a single portion.', 'The quantity is now set to 1. Total ₹816.',
    'I set the cart to one plate for ₹272. Total ₹816.', '₹272 for one plate.',
  ])('one beside a bill for three: %s', (text) => expect(namesOther(text, three, [])).toBe(true));
  it.each(['The cart total is 816.', '₹272 for one plate, ₹816 in all.', 'One plate is ₹272, so three plates come to ₹816.', 'The quantity has been changed from one to three.', 'Your cart is now at 3 plates.'])('and a true sentence is none: %s', (text) => (
    expect(namesOther(text, three, [])).toBe(false)
  ));
});

describe('what the last code review found', () => {
  const labels = (text: string) => parseAllergies(readBans(text).exclude_allergens ?? []).allergens.sort();
  it.each([
    'allergic to eggs and may have a reaction to milk', 'allergic to eggs and could have a severe reaction to dairy', 'allergic to eggs and am having trouble with milk', 'allergic to eggs, even in fried rice, and to dairy',
    'allergic to eggs, even in a salad or soup, and to milk', 'allergic to eggs and one dairy product', 'allergic to eggs, but sadly also to milk', 'allergic to eggs and I love spicy food but also to dairy',
  ])('a second allergy counts: %s', (text) => expect(labels(text)).toEqual(['dairy', 'egg']));
  it('"will die eating" still warns', () => expect(labels('allergic to peanuts and will die eating eggs')).toEqual(['egg', 'peanut']));
  it.each(['nut allergy and no issue with dairy', 'nut allergy and fine with dairy', 'nut allergy and my kid likes paneer', 'nut allergy and I enjoy paneer'])('a food that is fine does not: %s', (text) => (
    expect(labels(text)).not.toContain('dairy')
  ));
  it.each([
    ['under 500 and under 200 each', { max_price: 200, max_total: 500 }], ['under 500 but max 200 per plate', { max_price: 200, max_total: 500 }], ['each dish under 200 and order under 500', { max_price: 200, max_total: 500 }],
    ['each under 200 and at most 600', { max_price: 200, max_total: 600 }], ['every dish under 200, max 500', { max_price: 200, max_total: 500 }],
    ['budget 300 per person, max 200 per dish', { max_price: 200, whole_order: true }], ['budget 300 per head, under 200 per plate for 4', { max_price: 200, whole_order: true }],
    ['under 200 calzone', { max_price: 200, max_total: 200 }], ['under 200 per plate, 90 total minutes', { max_price: 200, max_eta_minutes: undefined }], ['under 200 each, 500 total calories', { max_price: 200, whole_order: true }],
    ['under 200 per plate, flat 101 all veg', { max_price: 200 }], ['at most 300 per dish, we were 75 in total', { max_price: 300, whole_order: true }],
  ])('a limit keeps its meaning: %s', (text, limits) => expect(readLimits(text)).toMatchObject(Object.fromEntries(Object.entries(limits).filter(([, value]) => value !== undefined))));
  it('no limit for the order comes from a price for each alone', () => {
    for (const text of ['budget 300 per person, max 200 per dish', 'under 200 per plate, 90 total minutes', 'under 200 each, 500 total calories', 'under 200 per plate, flat 101 all veg']) expect(readLimits(text).max_total).toBeUndefined();
  });

  const three = { ...receipt, total: 816, items: [{ ...receipt.items[0]!, quantity: 3, line_total: 816 }] };
  it.each([
    'I reduced your cart to 1 item.', 'I set the quantity to 1 item. Total ₹816.', 'I can make it ₹272 for one plate instead of ₹816.', 'I changed it to ₹272 for one plate, down from ₹816.',
  ])('one beside a bill for three: %s', (text) => expect(namesOther(text, three, [])).toBe(true));
  it.each(['Your cart is within budget at 816.', 'Your cart is good for just 2 people.', 'Your cart is ready to go at 8.', 'Every single plate is freshly made.', 'Each single serving is mild.'])('a true sentence is none: %s', (text) => (
    expect(namesOther(text, three, [])).toBe(false)
  ));
});
