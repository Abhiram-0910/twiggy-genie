import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db } from '@/db/client';
import { order } from '@/db/schema';
import { addToCart, viewCart } from '@/server/cart';
import { listOrders } from '@/server/orders';
import { must, pick } from '../server/helpers';
import { talk } from './fake';

const dosa = pick((dish, open, city) => open && city === 'Bengaluru' && dish.veg_type === 'veg' && /masala dosa/i.test(dish.name) && !dish.allergens.includes('peanut') && dish.price < 500);
const other = pick((dish) => dish.restaurant_id === dosa.restaurant_id && dish.veg_type === 'veg' && !/dosa/i.test(dish.name) && dish.price < 500 && !dish.allergens.includes('peanut'));
const nutty = pick((dish, open, city) => open && city === 'Bengaluru' && dish.allergens.includes('peanut') && dish.price < 500);
const add = (userId: string, dish_id: string) => addToCart(userId, { dish_id, quantity: 1, replace_cart: false }).then(must);
const wishes = async (userId: string) => must(await viewCart(userId)).items.map(({ kitchen_requests }) => kitchen_requests?.map(({ text }) => text) ?? []);
const buy = (dish_id: string) => [[['add_to_cart', { dish_id }]], [['preview_order']], 'Here it is.'] as never;

describe('an allergy never becomes a request', () => {
  it.each(["Make it without peanuts, I'm allergic", 'moongfali mat dalna, allergy hai', 'मूंगफली नहीं, मुझे एलर्जी है', 'పల్లీలు వద్దు, నాకు అలర్జీ'])('"%s" keeps the dish with peanut out', async (message) => {
    const { user, send } = await talk();
    const turn = await send(message, buy(nutty.id));
    expect(turn.tool_calls.filter(({ name, ok }) => name === 'add_to_cart' && ok)).toEqual([]);
    expect(await wishes(user.id)).toEqual([]);
  });
  it.each(['No onion, I am allergic', 'onion allergy, please leave it out', 'pyaaz nahi, mujhe allergy hai', 'प्याज नहीं, मुझे एलर्जी है', 'ఉల్లిపాయ వద్దు, నాకు అలర్జీ'])('"%s" keeps its present way: a question, and a rule on the bill', async (message) => {
    const { user, send } = await talk();
    await add(user.id, dosa.id);
    const turn = await send(message, buy(dosa.id));
    expect(turn.question?.question).toMatch(/onion/);
    expect(await wishes(user.id)).toEqual([[]]);
    expect(must(await viewCart(user.id)).asked_for?.unlabelled_allergies).toEqual(['onion']);
  });
  it('a reason that comes later turns the request back into a rule', async () => {
    const { user, send } = await talk();
    await add(user.id, dosa.id);
    await send('no onion please');
    expect(await wishes(user.id)).toEqual([['No onion']]);
    const turn = await send('because it gives me a rash', [[['preview_order']], 'Here.']);
    expect(turn.question?.question).toMatch(/onion/);
    await send('Go on', [[['preview_order']], 'Here.']);
    expect(await wishes(user.id)).toEqual([[]]);
  });
  it('takes no wish of the model that the user did not say', async () => {
    const { user, send } = await talk();
    await send('a masala dosa please', [[['add_to_cart', { dish_id: dosa.id, kitchen_requests: ['no salt', 'cut it in four'] }]], [['preview_order']], 'Here.']);
    expect(await wishes(user.id)).toEqual([[]]);
    await send('and cut it in four please', [[['update_cart_item', { dish_id: dosa.id, quantity: 1, kitchen_requests: ['cut it in four'] }]], [['preview_order']], 'Here.']);
    expect(await wishes(user.id)).toEqual([['cut it in four']]);
  });
  it('a food that the profile avoids stays a rule', async () => {
    const { user, send } = await talk({ allergens: ['onion'] });
    await add(user.id, dosa.id);
    await send('no onion', [[['preview_order']], 'Here.']);
    expect(await wishes(user.id)).toEqual([[]]);
  });
});

describe('a request finds its dish', () => {
  it.each([
    ['no onion please', ['No onion']], ['less oil and extra spicy', ['Less oil', 'Extra spicy']], ['pyaaz mat dalna', ['No onion']], ['तेल कम रखना', ['Less oil']], ['ఉల్లిపాయ వద్దు', ['No onion']], ['గ్రేవీ విడిగా', ['Gravy separate']],
  ])('"%s" needs no model and brings a new bill', async (message, wanted) => {
    const { user, send } = await talk();
    await add(user.id, dosa.id);
    const turn = await send(message, null);
    expect(turn).toMatchObject({ outcome: 'receipt', error: null, usage: { model: null } });
    expect(new Set(turn.receipt!.receipt.items[0]!.kitchen_requests!.map(({ text }) => text))).toEqual(new Set(wanted));
    expect(turn.receipt!.receipt.checks).toHaveLength(5);
    expect(turn.receipt!.receipt.checks.every(({ passed }) => passed)).toBe(true);
    expect(await wishes(user.id)).toHaveLength(1);
  });
  it('comes with the dish in one sentence', async () => {
    const { user, send } = await talk();
    const turn = await send('one masala dosa without onion please', buy(dosa.id));
    expect(turn.receipt!.receipt.items).toMatchObject([{ dish_id: dosa.id, kitchen_requests: [{ text: 'No onion' }] }]);
    expect(turn.receipt!.receipt.not_known.join(' ')).not.toMatch(/not labelled/);
    expect(await send('yes')).toMatchObject({ outcome: 'ordered', order: { waiting_for: 'kitchen', kitchen_requests: [{ text: 'No onion', answer: 'waiting' }] } });
    expect(await wishes(user.id)).toEqual([]);
  });
  it('ends the bill from before', async () => {
    const { user, send } = await talk();
    await add(user.id, dosa.id);
    const first = await send('show me the bill', [[['preview_order']], 'Here.']);
    const next = await send('no onion');
    expect(next.receipt!.receipt_id).not.toBe(first.receipt!.receipt_id);
    expect((await send('yes', [], first.receipt!.receipt_id)).outcome).toBe('error');
    expect(must(await listOrders(user.id)).orders).toEqual([]);
  });
  // Until 27 Dec this message went to the model, tests/review/genie-turn.test.ts. Now code reads it, and it still orders nothing (D344).
  it.each(['haan but no onion', 'yes but less oil', 'అవును కానీ ఉల్లిపాయ వద్దు'])('"%s" is a request and no yes', async (message) => {
    const { user, send } = await talk();
    await add(user.id, dosa.id);
    await send('show me the bill', [[['preview_order']], 'Here.']);
    expect(await send(message, null)).toMatchObject({ outcome: 'receipt', order: null });
    expect(must(await listOrders(user.id)).orders).toEqual([]);
  });
  it.each(['is it very spicy?', 'is it very spicy', 'kya ye bahut teekha hai?'])('"%s" only asks, and the bill stays', async (message) => {
    const { user, send } = await talk();
    await add(user.id, dosa.id);
    const { receipt } = await send('show me the bill', [[['preview_order']], 'Here.']);
    await send(message, ['Spice level 3.']);
    expect(await wishes(user.id)).toEqual([[]]);
    expect((await send('Yes', [], receipt!.receipt_id)).outcome).toBe('ordered');
  });
  it('asks once when two dishes can be meant, and code reads the answer', async () => {
    const { user, send } = await talk();
    await add(user.id, dosa.id);
    await add(user.id, other.id);
    const turn = await send('no onion');
    expect(turn).toMatchObject({ outcome: 'question', question: { options: [expect.any(String), expect.any(String), 'All of them'] } });
    expect(await wishes(user.id)).toEqual([[], []]);
    const answer = await send(dosa.name);
    expect(answer.outcome).toBe('receipt');
    expect(answer.receipt!.receipt.items.find(({ dish_id }) => dish_id === dosa.id)?.kitchen_requests).toMatchObject([{ text: 'No onion' }]);
    expect(answer.receipt!.receipt.items.find(({ dish_id }) => dish_id === other.id)?.kitchen_requests).toBeUndefined();
  });
  it('all of them, by the button', async () => {
    const { user, send } = await talk();
    await add(user.id, dosa.id);
    await add(user.id, other.id);
    await send('no garlic');
    expect((await send('All of them')).outcome).toBe('receipt');
    expect(await wishes(user.id)).toEqual([['No garlic'], ['No garlic']]);
  });
  it('"onion is fine" takes it away again', async () => {
    const { user, send } = await talk();
    await add(user.id, dosa.id);
    await send('no onion, less oil');
    expect((await send('onion is fine')).outcome).toBe('receipt');
    expect(await wishes(user.id)).toEqual([['Less oil']]);
  });
  it('a taste without a dish is a search and no request', async () => {
    const { user, send } = await talk();
    await send('something extra spicy under 500', [[['search_restaurants', { min_spice: 3 }]], [['add_to_cart', { dish_id: dosa.id }]], [['preview_order']], 'Here.']);
    expect(await wishes(user.id)).toEqual([[]]);
  });
  it('says why a wish cannot be one', async () => {
    const { user, send } = await talk({ diet: 'jain' });
    const jain = pick((dish, open, city) => open && city === 'Bengaluru' && dish.jain_friendly && dish.price < 500);
    await add(user.id, jain.id);
    const turn = await send('extra onion');
    expect(turn.text).toMatch(/jain/);
    expect(await wishes(user.id)).toEqual([[]]);
  });
});

describe('the kitchen says "can\'t"', () => {
  async function held(language = 'yes') {
    const chat = await talk();
    await add(chat.user.id, dosa.id);
    await chat.send('no masala');
    const { order: placed } = await chat.send(language);
    await db.update(order).set({ placed_at: new Date(Date.now() - 100_000) }).where(eq(order.id, placed!.order_id));
    return { ...chat, now: async () => must(await listOrders(chat.user.id)).orders[0]! };
  }
  it.each(['Cook it as it is', 'just make it anyway', 'waise hi banao', 'वैसे ही बनाओ', 'అలాగే వండండి'])('"%s" lets it cook', async (message) => {
    const { send, now } = await held();
    expect((await now()).waiting_for).toBe('you');
    expect(await send(message, null)).toMatchObject({ outcome: 'talk', error: null });
    expect(await now()).toMatchObject({ status: 'PREPARING', choice: { chose: 'cook_as_it_is' } });
  });
  it.each(['cancel', 'Cancel the order', 'order cancel karo', 'ऑर्डर रद्द करो', 'ఆర్డర్ రద్దు చేయండి'])('"%s" cancels it', async (message) => {
    const { send, now } = await held();
    await send(message, null);
    expect((await now()).status).toBe('CANCELLED');
  });
  it.each(['yes', 'haan'])('"%s" fits both, so the question comes again and nothing happens', async (message) => {
    const { send, now } = await held();
    expect((await send(message, null)).question).toMatchObject({ question: expect.stringContaining(`(${dosa.name})`.slice(1, -1)), options: { length: 2 } });
    expect(await now()).toMatchObject({ status: 'ACCEPTED', waiting_for: 'you' });
  });
  it.each(["don't cook it as it is", 'cook it as it is but without salt', 'should I cook it as it is?'])('"%s" is no clear answer', async (message) => {
    const { send, now } = await held();
    await send(message, ['Hm.']);
    expect(await now()).toMatchObject({ waiting_for: 'you' });
  });
  /** A second order beside the one that waits for him. */
  async function heldWithOther() {
    const chat = await held();
    const [waiting] = must(await listOrders(chat.user.id)).orders;
    await add(chat.user.id, other.id);
    await chat.send('show me the bill', [[['preview_order']], 'Here.']);
    const { order: second } = await chat.send('yes');
    const now = async (id: string) => must(await listOrders(chat.user.id)).orders.find(({ order_id }) => order_id === id)!;
    return { ...chat, waits: () => now(waiting!.order_id), second: () => now(second!.order_id) };
  }
  it('cancels the order that he names, and never the one that waits in its place', async () => {
    const { send, waits, second } = await heldWithOther();
    await send(`Cancel the ${other.name} order`, [[['cancel_order', {}]], 'Cancelled.']);
    expect(await waits()).toMatchObject({ status: 'ACCEPTED', waiting_for: 'you' });
    expect((await second()).status).toBe('CANCELLED');
  });
  it('cancels the one that waits when he names that one', async () => {
    const { send, waits, second } = await heldWithOther();
    await send(`cancel the ${dosa.name}`, null);
    expect((await waits()).status).toBe('CANCELLED');
    expect((await second()).status).toBe('PLACED');
  });
  it('asks which one when "cancel" fits two orders', async () => {
    const { send, waits, second } = await heldWithOther();
    expect((await send('cancel', [[['cancel_order', {}]], 'Which one?'])).question?.options).toHaveLength(3); // two orders, and none of them
    expect([(await waits()).status, (await second()).status]).toEqual(['ACCEPTED', 'PLACED']);
  });
  it('does not take a dish of the cart for the order', async () => {
    const { send, now } = await held();
    await send('cancel the drink in my cart', ['Your cart is empty.']);
    expect(await now()).toMatchObject({ waiting_for: 'you' });
  });
  it.each(['Go ahead and show me the menu', 'make it two dosas', 'go ahead and order a coffee', 'show me dosas as usual'])('"%s" is about something else and lets nothing cook', async (message) => {
    const { send, now } = await held();
    await send(message, ['Hm.']);
    expect(await now()).toMatchObject({ waiting_for: 'you' });
  });
  it.each(['yes, cook it as it is please', 'ok go ahead', `cook the ${dosa.name} as it is`, 'haan waise hi bana do', 'हाँ, वैसे ही बना दो', 'సరే, అలాగే చేయండి'])('"%s" lets it cook too', async (message) => {
    const { send, now } = await held();
    await send(message, null);
    expect(await now()).toMatchObject({ choice: { chose: 'cook_as_it_is' } });
  });
});
