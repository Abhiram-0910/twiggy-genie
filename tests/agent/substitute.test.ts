import { describe, expect, it } from 'vitest';
import { namedDishes } from '@/agent/named';
import type { Profile } from '@/contract';
import { viewCart } from '@/server/cart';
import { catalog } from '@/server/catalog';
import { MULTI_TURN } from '../../evals/scenarios';
import intents from '../../data/twiggy_genie_v1/intents.json';
import { must } from '../server/helpers';
import { type Script, talk } from './fake';

const dishIn = (city: string, name: string) => catalog.dishes.find((dish) => dish.name.startsWith(name) && !dish.allergens.includes('egg')
  && catalog.restaurants.some((row) => row.id === dish.restaurant_id && row.city === city && row.is_open))!.id;
const nearest = dishIn('Delhi', 'Schezwan Fried Rice');
const dosa = dishIn('Bengaluru', 'Mysore Masala Dosa');
const take = (dish_id: string): Script => [[['add_to_cart', { dish_id }]], [['preview_order']], 'Say yes when I should place it.'];
const other = dishIn('Bengaluru', 'Schezwan Fried Rice');
const guest = (city: 'Delhi' | 'Bengaluru') => talk({ city, diet: 'nonveg', allergens: ['egg'], budget: 5000 });

describe('a dish that this user cannot get (D164)', () => {
  it('intent 33: a substitute stays out of the cart until the user agrees, then it goes in with a bill and no second question', async () => {
    const { user, send } = await guest('Delhi');
    const offer = 'Egg fried rice holds egg. Shall I add Schezwan Fried Rice instead?';
    const first = await send('egg fried rice please', [[['add_to_cart', { dish_id: nearest }]], [['preview_order']], offer]);
    expect(first).toMatchObject({ receipt: null, outcome: 'question' });
    expect(must(await viewCart(user.id)).items).toEqual([]);
    const second = await send('yes', [(options) => {
      expect(options.tools!.map(({ name }) => name)).not.toContain('ask_user');
      return [['add_to_cart', { dish_id: nearest }]];
    }, [['preview_order']], 'Say yes when I should place it.']);
    expect(second).toMatchObject({ outcome: 'receipt', question: null });
    expect(second.receipt!.receipt.items).toMatchObject([{ dish_id: nearest, quantity: 1 }]);
  });

  it('the model is told to offer one dish, and not to ask when the last answer was a question already', async () => {
    const { send } = await guest('Delhi');
    const told: string[] = [];
    const listen = (step: string): Script => [[['add_to_cart', { dish_id: nearest }]], (options) => {
      told.push(JSON.stringify(options.prompt.at(-1)));
      return step;
    }];
    await send('egg fried rice please', listen('Shall I add Schezwan Fried Rice?'));
    await send('no, egg fried rice', listen('It holds egg. Say yes and I add Schezwan Fried Rice.'));
    expect(told[0]).toContain('ask once if you should add it');
    expect(told[1]).toContain('Do not ask a question');
  });

  it.each(['no egg fried rice, a dosa please', 'egg fried rice, or else a dosa', 'something spicy instead of egg fried rice'])('is no lock when he can get what he wishes: %s', async (message) => {
    const { send } = await guest('Bengaluru');
    expect((await send(message, take(dosa))).receipt!.receipt.items).toMatchObject([{ dish_id: dosa }]);
  });

  it('a dish that stood in the cart before may come back', async () => {
    const { user, send } = await guest('Bengaluru');
    await send('a mysore masala dosa', take(dosa));
    await send('egg fried rice instead', [[['update_cart_item', { dish_id: dosa, quantity: 0 }]], [['add_to_cart', { dish_id: other }]], [['add_to_cart', { dish_id: dosa }]], 'It holds egg.']);
    expect(must(await viewCart(user.id)).items).toMatchObject([{ dish_id: dosa }]);
  });
});

describe('the lock against the 40 intents and the 8 conversations', () => {
  const only = (text: string, profile: object) => namedDishes(text, { unlabelled_allergies: [], budget: null, address: null, ...profile } as unknown as Profile, null).only;
  it('is on only where the dish cannot be had', () => {
    const locked = intents.filter(({ text, profile }) => only(text, profile).length).map(({ id }) => id);
    expect(locked).toEqual([3, 5, 12, 15, 19, 26, 29, 33, 40]);
  });
  it('is never on in the conversations', () => {
    for (const { id, stages } of MULTI_TURN) for (const { intent } of stages) expect(only(intent.text, intent.profile), String(id)).toEqual([]);
  });
});
