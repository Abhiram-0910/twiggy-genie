import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { readLimits } from '@/agent/limits';
import { answerOf } from '@/agent/open-question';
import { hundredsInDigits } from '@/agent/quantity';
import { unplacedFoods, unplacedSums } from '@/agent/unplaced';
import { refusesCancelling, whichOrder } from '@/agent/which-order';
import type { Order } from '@/contract';
import { db } from '@/db/client';
import { order } from '@/db/schema';
import { addToCart, rulesOnCart, updateCartItem } from '@/server/cart';
import { placeOrder, previewOrder } from '@/server/checkout';
import { endGroup, joinGroup, openGroup, setFriendItem } from '@/server/group';
import { catalog } from '@/server/catalog';
import { cancelOrder, listOrders } from '@/server/orders';
import { must, pick } from '../server/helpers';
import { talk } from './fake';

// Findings of the review of 25 Dec, in its order. Each was a wrong order, a lost rule or a wrong limit.
const PANEER = 'D0618'; // Kadai Paneer, 272 rupees, dairy, Bengaluru
const plainDish = pick(({ price, allergens }, open, city) => open && city === 'Bengaluru' && price > 0 && price < 272 && !allergens.length);
const line = (dish_id: string) => ({ dish_id, quantity: 1, replace_cart: true });
async function ordered(id: string, dish = PANEER) {
  must(await addToCart(id, line(dish)));
  return must(await placeOrder(id, must(await previewOrder(id, {})).confirmation_id));
}
const statuses = async (id: string) => Object.fromEntries(must(await listOrders(id)).orders.map((row) => [row.order_id, row.status]));

/** Newest first, as the server lists them. */
const an = (order_id: string, kitchen: string, dish: string, total: number, can_cancel = true, status: Order['status'] = can_cancel ? 'PLACED' : 'PREPARING') => (
  { order_id, status, can_cancel, total, restaurant: { restaurant_id: kitchen, name: kitchen }, items: [{ name: dish }], placed_at: '2026-12-25T10:00:00.000Z' }) as unknown as Order;
const dosa = an('dosa', 'Dosa Corner 4', 'Mysore Masala Dosa', 200);
const cooking = an('biryani', 'Biryani House 7', 'Chicken Biryani', 310, false);
const thali = an('thali', 'Desi Tadka 9', 'Special Thali', 250);

describe('1, 2 and 10: the order that is meant, or none', () => {
  it.each<[string, Order[], string | null]>([
    ['cancel my biryani order', [dosa, cooking], 'biryani'], ['cancel the 310 one', [dosa, cooking], null], ['cancel my first order', [dosa, cooking], null],
    ['cancel my order', [dosa, cooking], null], ['cancel my order', [dosa], 'dosa'], ['cancel my pizza and the noodles', [dosa], null], ['cancel the ₹500 order', [dosa], null],
    ['cancel my order, nobody is at the house', [dosa, an('sweet', 'Sweet House 2', 'Rasmalai', 180)], null], ['cancel it, the price is too high', [dosa, an('ord_3', 'Tiffin 3', 'Lemon Rice', 180)], null],
    ['naa order ippudu cancel cheyyi', [dosa, thali], null], ['నా ఆర్డర్ ఇప్పుడు రద్దు చేయి', [dosa, thali], null], ['cancel my order just now', [dosa, thali], null], ['ippudu pettina order cancel cheyyi', [dosa, thali], null],
    ['pehle order cancel karo', [dosa, thali], null], ['pehla order cancel karo', [dosa, thali], null], ['cancel both orders', [dosa, thali, an('ord_4', 'Chaat Hub 1', 'Pani Puri', 90)], null], ['cancel all my orders', [dosa, thali], null],
    ["don't cancel my order", [dosa], null], ['do not cancel the dosa, cancel the thali', [dosa, thali], null], ['Cancel none', [dosa], null], ['order cancel mat karo', [dosa], null], ['मेरा ऑर्डर रद्द मत करो', [dosa], null], ['నా ఆర్డర్ రద్దు చేయకు', [dosa], null],
    ["why don't you cancel my order", [dosa], null], ['the food is not here, cancel my order', [dosa], null],
  ])('%s', (message, orders, meant) => expect(whichOrder(message, orders, undefined, false)).toBe(meant));
  it('a tap on “Cancel none” and a plain “don\'t” never reach the tool', async () => {
    expect(["don't cancel it", 'Cancel none', 'कोई रद्द मत करो', 'ఏదీ రద్దు చేయకు', 'Koi cancel mat karo'].map(refusesCancelling)).toEqual([true, true, true, true, true]);
    expect(['cancel it', "don't cancel the dosa, cancel the thali", 'a dosa please'].map(refusesCancelling)).toEqual([false, false, false]);
    const { user, send } = await talk();
    await ordered(user.id);
    await send('Thanks, that was nice.', [[['cancel_order']]]); // "Should I cancel this order?"
    expect((await send('Cancel none', null)).text).toBe('Nothing was cancelled.');
    const turn = await send("Please don't cancel my order.", [[['cancel_order']], 'It stays.']);
    expect(turn.question).toBeNull();
    expect(Object.values(await statuses(user.id))).toEqual(['PLACED']);
  });
  it('“both dosa orders” never reaches a third one, however often the model calls', async () => {
    const { user, send } = await talk();
    const other = (await ordered(user.id, plainDish.id)).order_id;
    const [a, b] = [(await ordered(user.id)).order_id, (await ordered(user.id)).order_id];
    const asked = await send('Cancel both the paneer orders.', [[['cancel_order']], [['cancel_order']], [['cancel_order']], 'Both are cancelled.']);
    expect(Object.values(await statuses(user.id))).toEqual(['PLACED', 'PLACED', 'PLACED']);
    const paneer = asked.question!.options!.filter((label) => label.includes('₹272'));
    await send(paneer[0]!, null);
    const again = await send('Cancel the paneer order.', [[['cancel_order']], 'It is cancelled.']);
    expect(again.question).toBeNull();
    expect(await statuses(user.id)).toEqual({ [other]: 'PLACED', [a]: 'CANCELLED', [b]: 'CANCELLED' });
  });
});

it('3: an allergy beside a cancellation is asked about, right behind the cancellation', async () => {
  const { user, send } = await talk();
  await ordered(user.id);
  const asked = await send('Cancel my order, paneer makes me ill.', [[['cancel_order']], 'It is cancelled.']);
  const turn = await send(asked.question!.options![0]!, null);
  expect(Object.values(await statuses(user.id))).toEqual(['CANCELLED']);
  expect(turn.question!.question).toContain('dairy');
  expect((await rulesOnCart(user.id)).open?.allergens).toEqual(['dairy']);
  expect(await addToCart(user.id, line(PANEER))).toMatchObject({ ok: false, refusal: { code: 'ALLERGEN_CONFLICT' } });
});

describe('4: an unanswered question about a food outlives an order', () => {
  it('that is placed by hand', async () => {
    const { user, send } = await talk();
    await send('Paneer makes me ill.', null);
    await ordered(user.id, plainDish.id);
    expect(await addToCart(user.id, line(PANEER))).toMatchObject({ ok: false, refusal: { code: 'ALLERGEN_CONFLICT' } });
  });
  it('and the end of a group that takes the last dish away', async () => {
    const { user, send } = await talk();
    await send('Paneer makes me ill.', null);
    must(await addToCart(user.id, line(plainDish.id)));
    const { link_token } = must(await openGroup(user.id));
    const { friend_key } = must(await joinGroup(link_token, { name: 'Ravi', diet: 'nonveg', allergens: [] }));
    must(await setFriendItem(friend_key, { dish_id: plainDish.id, quantity: 1 }));
    must(await updateCartItem(user.id, { dish_id: plainDish.id, quantity: 0 }));
    must(await endGroup(user.id));
    expect((await rulesOnCart(user.id)).open?.allergens).toEqual(['dairy']);
  });
});

it('6: a limit on an empty cart can be raised and lifted', async () => {
  const { user, send } = await talk();
  await send('I have 300 with me.', null);
  await send('Yes, the most', ['Good.']);
  expect((await rulesOnCart(user.id)).cap?.max_total).toBe(300);
  await send('Raise my budget to 800 in total.', ['Good.']);
  expect((await rulesOnCart(user.id)).cap?.max_total).toBe(800);
  await send('Any price is fine.', ['Good.']);
  expect((await rulesOnCart(user.id)).cap).toBeNull();
});

describe('7 and 8: the page gets the rules that hold, and no others', () => {
  it('a food that he was only asked about is no rule on the page', async () => {
    const { send, parts } = await talk();
    await send('Paneer makes me ill.', null);
    parts.length = 0;
    const turn = await send('Which kitchens near me are good and what do they cook there?', [[['search_restaurants', { exclude_allergens: ['milk', 'peanut'] }]], 'Some.']);
    expect(turn.tool_calls[0]!.args.exclude_allergens).toContain('dairy');
    const steps = parts.filter(({ type }) => type === 'data-step') as unknown as { data: { args: { exclude_allergens: string[] } } }[];
    expect(steps.map(({ data }) => data.args.exclude_allergens)).toEqual([['peanut'], ['peanut']]);
  });
  it('a new chat over an empty cart shows none of the old rules', async () => {
    const { user, send } = await talk();
    await send('Paneer makes me ill.', null);
    await send('Yes, leave it out', ['Good.']);
    expect((await rulesOnCart(user.id)).asked?.allergens).toEqual(['dairy']);
    const fresh = await talk({}, user);
    await fresh.send('a dosa please', ['Here.']);
    const rules = fresh.parts.filter(({ type }) => type === 'data-rules') as unknown as { data: { asked_for: unknown } }[];
    expect(rules.map(({ data }) => data.asked_for)).toEqual([null]);
  });
});

/** The limit that code reads, and the amounts that it asks about. */
const money = (message: string) => ({ limit: readLimits(message).max_price, asks: unplacedSums(message, readLimits(message), []) });
describe('9 and 14: amounts in words', () => {
  it.each([
    ['under two hundred and fifty rupees', 250], ['under two hundred fifty', 250], ['under one thousand five hundred', 1500], ['budget 1.5 thousand rupees', 1500], ['under one thousand two hundred and fifty rupees', 1250],
    ['under two hundred and five rupees', 205], ['do sau pachaas rupaye ke andar', 250], ['dhai sau se kam', 250], ['sadhe teen sau ke andar', 350], ['dedh hazaar ke andar', 1500], ['दो सौ पचास रुपये के अंदर', 250], ['రెండు వందల యాభై రూపాయల లోపు', 250],
    ['under five hundred', 500], ['paanch sau ke andar', 500], ['under a hundred', 100],
  ])('%s', (message, sum) => expect(readLimits(message).max_price).toBe(sum));
  it('a number that counts something else stays outside', () => {
    expect(['under two hundred 2 dosas', 'under two hundred thirty minutes', 'five hundred 20 people', 'under five hundred, 30 minutes', 'under two hundred 20 rotis', 'under five hundred twenty rotis'].map(hundredsInDigits)).toEqual(['under two hundred 2 dosas', 'under two hundred 30 minutes', 'five hundred 20 people', 'under 500, 30 minutes', 'under two hundred 20 rotis', 'under five hundred 20 rotis']);
  });
  // D290: only money or the end of the sentence behind the whole phrase makes it an amount. Everything else is asked about.
  it.each<[string, number]>([
    ['under two hundred 2 dosas', 200], ['five hundred 20 people', 500], ['under two hundred 20 rotis', 200], ['under two hundred twenty rotis', 220], ['I have two hundred and that is it', 200], ['a couple hundred for food', 100], ['under hundred rupees', 100],
    ['ek sau ikkis rupaye ke andar', 100], ['सौ रुपये के अंदर', 100], ['వంద రూపాయల లోపు', 100], ['రెండు వందల యాభై ఉన్నాయి', 250], ['one thousand something is all I have', 1000],
  ])('%s: asked about', (message, sum) => expect(money(message)).toEqual({ limit: undefined, asks: [sum] }));
  it('nothing can be ordered before the answer', async () => {
    const { user, send } = await talk({ budget: null });
    must(await addToCart(user.id, line(PANEER)));
    expect((await send('paneer under two hundred fifty near me', null)).question!.question).toBe('Is ₹250 the most for the whole order?');
    expect(await previewOrder(user.id, {})).toMatchObject({ ok: false, refusal: { code: 'OVER_LIMIT' } });
    await send('Yes, the most', ['Good.']);
    expect(await previewOrder(user.id, {})).toMatchObject({ ok: false, refusal: { code: 'OVER_LIMIT' } });
  });
  it.each(['a paneer dosa under two hundred fifty', 'paneer dosa in fifteen minutes', 'paneer tikka do sau pachaas ke andar', 'पनीर टिक्का दो सौ पचास रुपये के अंदर'])('no needless question for “%s”', (message) => expect(unplacedFoods(message, { held: [] })).toEqual([]));
});

it('11: a tap on an order that the kitchen has begun is answered in plain words, and the other one stays', async () => {
  const { user, send } = await talk();
  const late = await ordered(user.id);
  const other = await ordered(user.id, plainDish.id);
  const asked = await send('Cancel my order.', [[['cancel_order']]]);
  await db.update(order).set({ placed_at: new Date(Date.now() - 100_000) }).where(eq(order.id, late.order_id));
  const turn = await send(asked.question!.options!.find((label) => label.includes('₹272'))!, null);
  expect(turn.text).toBe('That order can no longer be cancelled.');
  expect((await statuses(user.id))[other.order_id]).toBe('PLACED');
});

// Findings of the second review, of the repairs above.
describe('the second review', () => {
  it('two amounts are never added up', () => {
    expect(['my budget is five hundred and one hundred for dessert', 'between two hundred and three hundred rupees', 'ek hazaar paanch sau', 'one thousand five hundred and fifty rupees'].map(hundredsInDigits))
      .toEqual(['my budget is five hundred and one hundred for dessert', 'between two hundred and 300 rupees', '1500', '1550 rupees']);
    expect(money('between two hundred and three hundred rupees').asks.sort()).toEqual([200, 300]);
  });
  it.each(['my order was not cancelled, please do it', 'why is my order not cancelled yet?', 'mera order cancel nahi hua', 'मेरा ऑर्डर रद्द नहीं हुआ'])('a complaint keeps nothing and cancels nothing unasked: %s', (message) => {
    expect(refusesCancelling(message)).toBe(false);
    expect(whichOrder(message, [dosa], undefined, false)).toBeNull();
  });
  it.each(["I don't want my order cancelled", 'mera order cancel nahi karna', 'mera order cancel nahi hona chahiye', 'never cancel it'])('a wish to keep it: %s', (message) => expect(refusesCancelling(message)).toBe(true));
  it('it was not cancelled: one tap does it', async () => {
    const { user, send } = await talk();
    const { order_id } = await ordered(user.id);
    const asked = await send('My order was not cancelled, please do it.', [[['cancel_order']]]);
    expect(asked.question!.question).toBe('Should I cancel this order?');
    await send(asked.question!.options![0]!, null);
    expect(await statuses(user.id)).toEqual({ [order_id]: 'CANCELLED' });
  });
  it.each<[string, Order[], string | null]>([
    ['cancel my order, I will take chicken biryani instead', [dosa, cooking], null], ['cancel my order, I will take the dosa instead', [dosa, thali], null], ['cancel my order, I will take chicken biryani instead', [dosa], null],
    ['cancel the biryani, the dosa can stay', [dosa, cooking], null], ['cancel the dosa and the thali', [dosa, thali], null], ['cancel the dosa, it was 200', [dosa, thali], null], ['cancel the dosa order please', [dosa, thali], 'dosa'], ['cancel both, the dosa and the thali', [dosa, thali], null],
  ])('only the part about cancelling names the order: %s', (message, orders, meant) => expect(whichOrder(message, orders, undefined, false)).toBe(meant));
  it('an order that he cancelled by hand in the meantime is called cancelled', async () => {
    const { user, send } = await talk();
    const first = await ordered(user.id);
    await ordered(user.id, plainDish.id);
    const asked = await send('Cancel my order.', [[['cancel_order']]]);
    must(await cancelOrder(user.id, first.order_id));
    expect((await send(asked.question!.options!.find((label) => label.includes('₹272'))!, null)).text).toBe('That order is cancelled.');
    expect(Object.values(await statuses(user.id)).sort()).toEqual(['CANCELLED', 'PLACED']);
  });
  it('an allergy beside “which order?” is asked about with the next answer', async () => {
    const { user, send } = await talk();
    await ordered(user.id);
    await ordered(user.id, plainDish.id);
    const asked = await send('Cancel my order, paneer makes me ill.', [[['cancel_order']]]);
    expect(asked.question!.question).toBe('Which order should I cancel?');
    const turn = await send(asked.question!.options![0]!, null);
    expect(turn.text).toBe('That order is cancelled.');
    expect(turn.question!.question).toContain('dairy');
    expect((await send('Yes, leave it out', ['Good.'])).question).toBeNull();
    expect((await rulesOnCart(user.id)).asked?.allergens).toEqual(['dairy']);
  });
  it('and also when he does not tap', async () => {
    const { user, send } = await talk();
    await ordered(user.id);
    await ordered(user.id, plainDish.id);
    await send('Cancel my order, paneer makes me ill.', [[['cancel_order']]]);
    expect((await send('What do you have for breakfast near me today?', null)).question!.question).toContain('dairy');
  });
});

// And of the third, of those.
describe('the third review', () => {
  const waiting = async (message = 'Cancel my order, paneer makes me ill.', orders = 2) => {
    const one = await talk();
    await ordered(one.user.id);
    if (orders > 1) await ordered(one.user.id, plainDish.id);
    const asked = await one.send(message, [[['cancel_order']]]);
    expect(asked.question!.options!.at(-1)).toBe('Cancel none');
    return { ...one, options: asked.question!.options! };
  };
  const open = async (id: string) => (await rulesOnCart(id)).open?.allergens;
  it.each([['No', 'PLACED', []], ['Yes', 'CANCELLED', [[['cancel_order']]]]] as const)('“%s” answers the question about the order, never the one he has not seen', async (word, status, steps) => {
    const { user, send } = await waiting('My order was not cancelled, paneer makes me ill.', 1);
    const turn = await send(word, [...steps, 'All right.'] as Parameters<typeof send>[1]);
    expect(Object.values(await statuses(user.id))).toEqual([status]);
    expect(turn.question!.question).toContain('dairy');
    expect(await open(user.id)).toEqual(['dairy']);
    expect((await rulesOnCart(user.id)).asked?.allergens ?? []).toEqual([]);
  });
  it('typed in his own words, the order goes first and the question comes behind it', async () => {
    const { user, send } = await waiting();
    const turn = await send('the 272 one', [[['cancel_order']], 'It is cancelled.']);
    expect(Object.values(await statuses(user.id)).sort()).toEqual(['CANCELLED', 'PLACED']);
    expect(turn.question!.question).toContain('dairy');
  });
  it('“Cancel none” is confirmed, and then the question comes', async () => {
    const { user, send } = await waiting();
    const turn = await send('Cancel none', null);
    expect([turn.text, Object.values(await statuses(user.id))]).toEqual(['Nothing was cancelled.', ['PLACED', 'PLACED']]);
    expect(turn.question!.question).toContain('dairy');
  });
  it('a question that the toolbox has asked does not come a second time', async () => {
    const { user, send } = await talk();
    await ordered(user.id);
    const turn = await send('Cancel my order and add another one, paneer makes me ill.', [[['add_to_cart', { dish_id: PANEER }]], 'One moment.']);
    expect(turn.question!.question).toContain('dairy');
    expect((await send('How long does a delivery take here?', ['About half an hour.'])).question).toBeNull();
  });
  it.each<[string, string | null]>([
    ['cancel my order, the chicken biryani', null], ['cancel the order, the 450 one', null], ['Cancel my order. It was the biryani.', null], ['cancel my order, the dosa', 'dosa'],
    ['cancel my order and get me noodles', null], ['cancel my order, I want biryani under 300', null],
  ])('one order, and he names another dish: %s', (message, meant) => expect(whichOrder(message, [dosa], undefined, false)).toBe(meant));
  it.each([['under two hundred and fifty near me', 250], ['under two hundred fifty veg thali', 250], ['paneer under two hundred fifty which is spicy', 250], ['under two hundred twenty rotis', 220], ['under three hundred thirty minutes', 330]])('%s: asked about, never read silently', (message, sum) => (
    expect(money(message)).toEqual({ limit: undefined, asks: [sum] })));
});

// And of the fourth.
describe('the fourth review', () => {
  it.each<[string, Order[], string | null]>([
    ['Cancel the thali, not the dosa', [dosa], null], ['cancel my order, not the dosa', [dosa], null], ['cancel my order, it was the dosa', [dosa], null], ['cancel my order, the dosa took too long', [dosa], null],
  ])('never the order that he wants to keep: %s', (message, orders, meant) => expect(whichOrder(message, orders, undefined, false)).toBe(meant));
  it.each([
    ['under two hundred 20 gulab jamuns', 200], ['under five hundred 20 burgers', 500], ['under five hundred fifteen hai', 515], ['my budget is two hundred ten but I want dosa', 210], ['under two hundred 50 rupees', 200], ['under two hundred fifty near me', 250],
  ])('%s: asked about, never read silently', (message, sum) => { expect(money(message).limit).toBeUndefined(); expect(money(message).asks).toContain(sum); });
  it('no mark of ours is left in the text', () => expect(hundredsInDigits('two hundred 20 gulab jamuns and one hundred and 5 rolls')).toBe('two hundred 20 gulab jamuns and one hundred and 5 rolls'));
  it('a rule in the usual words settles an amount that he was not asked about yet, a bare yes or no does not', () => {
    const open = { allergens: [], sums: [400] };
    expect(answerOf(open, ['under 400 in total'], true).noted).toEqual([400]);
    expect(answerOf(open, ['any price is fine'], true).noted).toEqual([400]);
    expect([answerOf(open, ['no'], true), answerOf(open, ['yes'], true)]).toEqual([{ out: [], fine: [], noted: [] }, { out: [], fine: [], noted: [] }]);
  });
});

// D289, 26 Dec: code cancels at once only what it knows to the last word.
describe('cancelling: every word is known, or he is asked', () => {
  it.each<[string, Order[], string | null]>([
    ['Cancel the paneer order not the dosa.', [dosa], null], ['cancel my order, keep the dosa', [dosa], null], ['cancel my order, we already cooked', [dosa], null], ['cancel the dosa? no', [dosa], null], ['anything but the dosa, cancel', [dosa, thali], null],
    ['can I cancel my order?', [dosa], null], ['you cancelled my order', [dosa], null], ['is my order cancelled', [dosa], null], ['cancel?', [dosa], null], ['cancel my order for a pizza', [dosa], null], ['cancel the dosa from Desi Tadka 9', [dosa, thali], null],
    ['मेरा ऑर्डर रद्द करो, डोसा रहने दो', [dosa], null], ['naa order cancel cheyyi, dosa unchu', [dosa], null], ['ఆర్డర్ రద్దు చేయి, దోస ఉంచు', [dosa], null],
    ['Please cancel my order now.', [dosa], 'dosa'], ['can you cancel my order please?', [dosa], 'dosa'], ['mera order cancel kar do', [dosa], 'dosa'], ['मेरा ऑर्डर रद्द कर दीजिए', [dosa], 'dosa'], ['నా ఆర్డర్ రద్దు చేయండి', [dosa], 'dosa'],
    ['Cancel the order from Desi Tadka 9.', [dosa, thali], 'thali'], ['mysore masala dosa cancel karo', [dosa, thali], 'dosa'], ['cancel the dosa', [dosa, an('b', 'Dosa Corner 4', 'Rava Dosa', 150)], null], ['cancel the masala dosa', [dosa, an('b', 'Dosa Corner 4', 'Rava Dosa', 150)], 'dosa'],
  ])('%s', (message, orders, meant) => expect(whichOrder(message, orders, undefined, false)).toBe(meant));
  it('no name in the data holds a word that could spare an order', () => {
    const words = new Set([...catalog.dishes, ...catalog.restaurants].flatMap(({ name }) => name.toLowerCase().split(/[^a-z]+/)));
    expect(['no', 'not', 'none', 'without', 'keep', 'only', 'but', 'except', 'stay', 'never', 'other', 'instead'].filter((word) => words.has(word))).toEqual([]);
  });
  it('an answer to the question may name the total, and nothing that turns it round', () => {
    const asked = [{ order_id: 'dosa', label: 'Dosa Corner 4, ₹200' }, { order_id: 'thali', label: 'Desi Tadka 9, ₹250' }];
    expect(['Dosa Corner 4, ₹200', 'the 250 one', 'thali', 'not the 250 one', 'anything but Dosa Corner 4, ₹200', 'both', 'the order'].map((message) => whichOrder(message, [dosa, thali], asked, false)))
      .toEqual(['dosa', 'thali', 'thali', null, null, null, null]);
  });
});
