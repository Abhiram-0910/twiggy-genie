import { describe, expect, it } from 'vitest';
import { MAX_QUANTITY } from '@/contract';
import { addToCart, viewCart } from '@/server/cart';
import { placeOrder, previewOrder } from '@/server/checkout';
import { joinGroup, openGroup, setFriendItem } from '@/server/group';
import { listOrders } from '@/server/orders';
import { type Script, talk } from '../agent/fake';
import { must } from '../server/helpers';

const paneer = 'D0618';
const rice = 'D0606';
const paratha = 'D0603';
const preview = (userId: string) => previewOrder(userId, {} as Parameters<typeof previewOrder>[1]);
const add = (userId: string, dish_id: string, quantity = 1) => addToCart(userId, { dish_id, quantity, replace_cart: false });
const bill: Script = [[['add_to_cart', { dish_id: paneer }]], [['preview_order']], 'Shall I place it?'];
const tryToOrder: Script = [[['place_order']], 'Here is the result.'];
const setup = () => talk({ city: 'Bengaluru', diet: 'veg', budget: 10_000 });

// Each of these faults was reproduced on 734d4eb. All are repaired and pass now.
describe('approval after a receipt', () => {
  it.each([
    ['please swap it for rice', 'yes'],
    ['isko chawal se badal do', 'haan'],
    ['इसे चावल से बदल दो', 'हाँ'],
    ['దీన్ని అన్నంతో మార్చండి', 'అవును'],
  ])('retires the old receipt after a cut-off answer to %s', async (change, yes) => {
    const { user, send } = await setup();
    await send('Kadai Paneer, please.', bill);
    const interrupted = await send(change, [{ half: 'I can swap it for', then: 'length' }]);
    expect(interrupted.receipt).toBeNull();
    expect(interrupted.outcome).toBe('error');
    await send(yes, tryToOrder);
    expect(must(await listOrders(user.id)).orders).toEqual([]);
    expect(must(await viewCart(user.id)).items).toMatchObject([{ dish_id: paneer, quantity: 1 }]);
  });

  it('accepts a polite approval immediately after an order question', async () => {
    const { send } = await setup();
    await send('Kadai Paneer, please.', bill);
    expect((await send('thanks, yes', null)).order?.total).toBe(272);
  });

  it('remembers an unchanged receipt after a plain spice question', async () => {
    const { send } = await setup();
    await send('Kadai Paneer, please.', bill);
    await send('Is it very spicy?', ['It is a 4 out of 5.']);
    expect(await send('yes', tryToOrder)).toMatchObject({ order: null, receipt: { receipt: { total: 272 } } });
    expect((await send('yes', tryToOrder)).order?.total).toBe(272);
  });

  it('handles approval after a plain spice question when the model is unavailable', async () => {
    const { send } = await setup();
    await send('Kadai Paneer, please.', bill);
    await send('Is it very spicy?', ['It is a 4 out of 5.']);
    expect(await send('yes', null)).toMatchObject({ order: null, receipt: { receipt: { total: 272 } } });
    expect((await send('yes', null)).order?.total).toBe(272);
  });

  it.each([
    ['Should I order a lassi?', 'yes'],
    ['Lassi order kar doon?', 'haan'],
    ['क्या लस्सी ऑर्डर कर दूँ?', 'हाँ'],
    ['లస్సీ ఆర్డర్ చేయాలా?', 'అవును'],
  ])('treats the typed answer to "%s" as about the lassi', async (question, yes) => {
    const { user, send } = await setup();
    const offered = await send('Kadai Paneer, please.', [...bill.slice(0, 2), question]);
    expect(offered.receipt?.receipt.total).toBe(272);
    await send(yes, ['I can look for lassi.']);
    expect(must(await listOrders(user.id)).orders).toEqual([]);
  });

  it('retires a different tab’s earlier confirmation when a replacement preview is refused for price', async () => {
    const { user, send } = await setup();
    must(await add(user.id, paneer));
    const earlier = must(await preview(user.id));
    const turn = await send('Check if a cheaper bill is possible.', [[['preview_order', { max_total: 200 }]], 'The bill is above ₹200.']);
    expect(turn.tool_calls.at(-1)).toMatchObject({ name: 'preview_order', refusal_code: 'OVER_LIMIT' });
    expect(turn.receipt).toBeNull();
    expect((await placeOrder(user.id, earlier.confirmation_id)).ok).toBe(false);
  });
});

describe('substitute agreement', () => {
  const ask = 'Egg fried rice only, or cancel.';
  const addRice: Script = [[['add_to_cart', { dish_id: rice }]], 'Jeera Rice is in your cart.'];

  it('keeps a substitute out if the user gives cancellation as the only alternative', async () => {
    const { user, send } = await talk({ city: 'Bengaluru', diet: 'veg', allergens: ['egg'] });
    await send(ask, addRice);
    expect(must(await viewCart(user.id)).items).toEqual([]);
  });

  it('lets the user choose another dish explicitly', async () => {
    const { user, send } = await talk({ city: 'Bengaluru', diet: 'veg', allergens: ['egg'] });
    await send('Egg fried rice if possible, otherwise Jeera Rice.', addRice);
    expect(must(await viewCart(user.id)).items).toMatchObject([{ dish_id: rice, quantity: 1 }]);
  });

  it('keeps an unoffered dish out after yes to an offer for a different substitute', async () => {
    const { user, send } = await talk({ city: 'Bengaluru', diet: 'veg', allergens: ['egg'] });
    const offered = await send('Egg fried rice, please.', [[['add_to_cart', { dish_id: rice }]], 'I can offer Jeera Rice for ₹272. Shall I add it?']);
    expect(offered.receipt).toBeNull();
    expect(must(await viewCart(user.id)).items).toEqual([]);
    await send('yes', [[['add_to_cart', { dish_id: paratha }]], [['preview_order']], 'Shall I place it?']);
    expect(must(await viewCart(user.id)).items.map(({ dish_id }) => dish_id)).not.toContain(paratha);
  });

  it('does not treat a friend’s existing dish as a prior dish of the host', async () => {
    const { user, send } = await talk({ city: 'Bengaluru', diet: 'veg', allergens: ['egg'] });
    must(await add(user.id, paneer));
    const link = must(await openGroup(user.id));
    const friend = must(await joinGroup(link.link_token, { name: 'Review guest', diet: 'veg', allergens: [] }));
    must(await setFriendItem(friend.friend_key, { dish_id: rice, quantity: 1 }));
    await send('Egg fried rice for me, please.', addRice);
    expect(must(await viewCart(user.id)).items.map(({ dish_id }) => dish_id)).toEqual([paneer, rice]);
  });
});

describe('cart rules independent of the chat', () => {
  it('invalidates the earlier manual bill and applies a dairy rule to a full cart', async () => {
    const { user, send } = await setup();
    must(await add(user.id, paneer, MAX_QUANTITY));
    const old = must(await preview(user.id));
    await send('I am allergic to dairy.', null);
    expect((await placeOrder(user.id, old.confirmation_id)).ok).toBe(false);
    expect(await preview(user.id)).toMatchObject({ ok: false, refusal: { code: 'ALLERGEN_CONFLICT' } });
    expect(must(await viewCart(user.id)).item_count).toBe(MAX_QUANTITY);
  });

  it('keeps a new total cap when a different tab opens a fresh manual bill', async () => {
    const { user, send } = await setup();
    must(await add(user.id, paneer));
    const old = must(await preview(user.id));
    await send('My budget is 200 rupees total.', null);
    expect((await placeOrder(user.id, old.confirmation_id)).ok).toBe(false);
    const fresh = await preview(user.id);
    expect.soft(fresh).toMatchObject({ ok: false, refusal: { code: 'OVER_LIMIT' } });
    if (fresh.ok) await placeOrder(user.id, fresh.confirmation_id);
    expect(must(await listOrders(user.id)).orders).toEqual([]);
  });

  it('counts the host’s rule for the host and retains the friend’s separate bill lines', async () => {
    const { user, send } = await setup();
    must(await add(user.id, paneer));
    const link = must(await openGroup(user.id));
    const friend = must(await joinGroup(link.link_token, { name: 'Review guest', diet: 'veg', allergens: [] }));
    must(await setFriendItem(friend.friend_key, { dish_id: paneer, quantity: 1 }));
    const old = must(await preview(user.id));
    await send('I am allergic to dairy.', null);
    expect((await placeOrder(user.id, old.confirmation_id)).ok).toBe(false);
    expect(await preview(user.id)).toMatchObject({ ok: false, refusal: { code: 'ALLERGEN_CONFLICT' } });
    expect(must(await viewCart(user.id)).items).toHaveLength(2);
  });

  it('keeps a group total cap after a friend changes quantity', async () => {
    const { user, send } = await setup();
    must(await add(user.id, rice));
    const link = must(await openGroup(user.id));
    const friend = must(await joinGroup(link.link_token, { name: 'Review guest', diet: 'veg', allergens: [] }));
    must(await setFriendItem(friend.friend_key, { dish_id: rice, quantity: 1 }));
    await send('My budget is 600 rupees total.', null);
    must(await setFriendItem(friend.friend_key, { dish_id: rice, quantity: 2 }));
    const fresh = await preview(user.id);
    expect.soft(fresh).toMatchObject({ ok: false, refusal: { code: 'OVER_LIMIT' } });
    if (fresh.ok) await placeOrder(user.id, fresh.confirmation_id);
    expect(must(await listOrders(user.id)).orders).toEqual([]);
  });
});
