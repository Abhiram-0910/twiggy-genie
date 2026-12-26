import { describe, expect, it } from 'vitest';
import { addToCart, updateCartItem, viewCart } from '@/server/cart';
import { getMenu, search } from '@/server/catalog';
import { placeOrder, previewOrder } from '@/server/checkout';
import { must, newUser } from '../server/helpers';
import { talk } from './fake';

const LINE = { dish_id: 'D0618', quantity: 1, replace_cart: false };
/** What a hand in another tab and another assistant do: a bill without any limit. */
const byHand = (id: string) => previewOrder(id, {});
const TOO_SLOW = { ok: false, refusal: { code: 'TOO_SLOW', message: expect.stringContaining('You named it in the chat') } };

async function filled() {
  const talked = await talk();
  must(await addToCart(talked.user.id, LINE));
  const { eta_minutes } = must(await byHand(talked.user.id)).receipt.delivery;
  return { ...talked, eta: eta_minutes };
}

describe('a limit on the arrival time from the chat lies on the cart (D293)', () => {
  it('holds for a bill by hand, and one minute more passes', async () => {
    const { user, send, eta } = await filled();
    await send(`It must be here within ${eta - 1} minutes.`, ['I keep to that.']);
    expect(await byHand(user.id)).toMatchObject(TOO_SLOW);
    // A wider limit of the caller does not help, a tighter one still counts.
    expect(await previewOrder(user.id, { max_eta_minutes: 600 })).toMatchObject(TOO_SLOW);
    await send(`Within ${eta} minutes is fine.`, ['Good.']);
    expect(must(await byHand(user.id)).receipt.delivery.eta_minutes).toBe(eta);
    expect(await previewOrder(user.id, { max_eta_minutes: eta - 1 })).toMatchObject({ ok: false, refusal: { code: 'TOO_SLOW' } });
  });
  it('ends a bill that was made before it, wherever that stands', async () => {
    const { user, send, eta } = await filled();
    const { confirmation_id } = must(await byHand(user.id));
    await send(`Within ${eta - 1} minutes please.`, ['I keep to that.']);
    expect(await placeOrder(user.id, confirmation_id)).toMatchObject({ ok: false });
  });
  it('is taken back in words, also from another chat', async () => {
    const { user, send, eta } = await filled();
    await send(`Within ${eta - 1} minutes.`, ['I keep to that.']);
    const other = await talk({}, user);
    await other.send('Time does not matter.', ['Good.']);
    expect(await byHand(user.id)).toMatchObject({ ok: true });
  });
  it('price and time do not push each other off the cart, also from two chats', async () => {
    const { user, send, eta } = await filled();
    await send('The total can be at most ₹200.', ['I keep to that.']);
    const other = await talk({}, user);
    await other.send(`Within ${eta} minutes.`, ['I keep to that.']);
    expect(await byHand(user.id)).toMatchObject({ ok: false, refusal: { code: 'OVER_LIMIT' } });
    await other.send(`Within ${eta - 1} minutes.`, ['I keep to that.']);
    await send('The total can be at most ₹900.', ['Good.']);
    expect(await byHand(user.id)).toMatchObject(TOO_SLOW);
  });
  it('named before anything is in the cart, it waits there for the first dish, also one from another tab', async () => {
    const { user, send } = await talk();
    await send('It must be here within 5 minutes, whatever I take.', ['I keep to that.']);
    must(await addToCart(user.id, LINE));
    expect(await byHand(user.id)).toMatchObject(TOO_SLOW);
    const { user: rich, send: tell } = await talk();
    await tell('The whole order must be at most ₹200.', ['I keep to that.']);
    must(await addToCart(rich.id, LINE));
    expect(await byHand(rich.id)).toMatchObject({ ok: false, refusal: { code: 'OVER_LIMIT' } });
  });
  it('comes along with a cart that the chat fills', async () => {
    const { user, send } = await talk();
    await send('Kadai paneer within 200 minutes.', [[['add_to_cart', LINE]], 'It is in your cart.']);
    must(await updateCartItem(user.id, { dish_id: LINE.dish_id, quantity: 2 }));
    expect(must(await byHand(user.id)).receipt.checks.find(({ rule }) => rule === 'eta')!.says).toContain('200');
  });
  it('goes with the last dish, and is no part of what a tool shows', async () => {
    const { user, send, eta } = await filled();
    await send(`Within ${eta - 1} minutes.`, ['I keep to that.']);
    expect(JSON.stringify(must(await viewCart(user.id)))).not.toContain('max_eta');
    must(await updateCartItem(user.id, { dish_id: LINE.dish_id, quantity: 0 }));
    must(await addToCart(user.id, LINE));
    expect(await byHand(user.id)).toMatchObject({ ok: true });
  });
});

it('the menu gives each dish the arrival time of the search and of the bill', async () => {
  const { id } = await newUser();
  const found = must(await search(id, { query: 'kadai paneer', veg_only: false, open_only: true, limit: 10 })).restaurants[0]!;
  const menu = must(await getMenu(id, found.restaurant_id));
  expect(menu.dishes).toHaveLength(25);
  for (const dish of found.dishes) expect(menu.dishes.find(({ dish_id }) => dish_id === dish.dish_id)!.eta_minutes).toBe(dish.eta_minutes);
  must(await addToCart(id, { ...LINE, dish_id: found.dishes[0]!.dish_id }));
  expect(must(await byHand(id)).receipt.delivery.eta_minutes).toBe(found.dishes[0]!.eta_minutes);
});
