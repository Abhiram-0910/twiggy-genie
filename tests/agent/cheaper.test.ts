import { describe, expect, it } from 'vitest';
import { cheaperOf } from '@/domain/cheaper';
import { addToCart, viewCart } from '@/server/cart';
import { catalog } from '@/server/catalog';
import { listOrders } from '@/server/orders';
import { must, pick } from '../server/helpers';
import { talk } from './fake';

const eater = { diet: 'veg' as const, allergens: [] };
const dear = pick((dish, open, city) => open && city === 'Bengaluru' && dish.price < 400 && dish.veg_type === 'veg' && cheaperOf(dish, catalog.dishes, eater)?.differs.length === 0);
const cheap = cheaperOf(dear, catalog.dishes, eater)!;
const second = pick((dish) => dish.restaurant_id === dear.restaurant_id && dish.name !== dear.name && dish.veg_type === 'veg' && dish.price < 400 && cheaperOf(dish, catalog.dishes, eater) !== undefined);
const add = (userId: string, dish_id: string, quantity = 1) => addToCart(userId, { dish_id, quantity, replace_cart: false }).then(must);
const cart = async (userId: string) => must(await viewCart(userId)).items.map(({ dish_id, quantity }) => [dish_id, quantity]);

describe('the cheaper dish of the same name', () => {
  it('stands on the bill as a note, and nothing is swapped without the user', async () => {
    const { user, send } = await talk({ diet: 'veg' });
    await add(user.id, dear.id);
    const { receipt } = await send('show me the bill', [[['preview_order']], 'Here.']);
    expect(receipt!.receipt.not_known).toContain(`${dear.name}: the same dish is also listed here for ${cheap.dish.price} rupees, ${cheap.less} less.`);
    expect(await cart(user.id)).toEqual([[dear.id, 1]]);
  });
  it.each(['take the cheaper one', 'Yes, take the cheaper one please', `The cheaper ${dear.name}`, 'sasta wala le lo', 'haan sasta wala kar do', 'सस्ता वाला ले लो', 'हाँ, सस्ता वाला दे दो', 'చవకైనది తీసుకో', 'తక్కువ ధర ఉన్నది ఇవ్వండి', 'chavakaina di teesuko'])('"%s" swaps it without a model, brings a new bill and orders nothing', async (message) => {
    const { user, send } = await talk({ diet: 'veg' });
    await add(user.id, dear.id, 2);
    const old = await send('show me the bill', [[['preview_order']], 'Here.']);
    const turn = await send(message, null);
    expect(turn).toMatchObject({ outcome: 'receipt', order: null, usage: { model: null } });
    expect(turn.text).toContain(`₹${cheap.dish.price}`);
    expect(turn.receipt!.receipt.items).toMatchObject([{ dish_id: cheap.dish.id, quantity: 2 }]);
    expect(turn.receipt!.receipt_id).not.toBe(old.receipt!.receipt_id);
    expect(must(await listOrders(user.id)).orders).toEqual([]);
  });
  it('takes the requests to the kitchen along', async () => {
    const { user, send } = await talk({ diet: 'veg' });
    await add(user.id, dear.id);
    await send('less oil');
    expect((await send('take the cheaper one')).receipt!.receipt.items).toMatchObject([{ dish_id: cheap.dish.id, kitchen_requests: [{ text: 'Less oil' }] }]);
  });
  it('asks which one when two can be meant', async () => {
    const { user, send } = await talk({ diet: 'veg' });
    await add(user.id, dear.id);
    await add(user.id, second.id);
    const turn = await send('take the cheaper one', null);
    expect(turn).toMatchObject({ outcome: 'question', question: { options: { length: 2 } } });
    expect(await cart(user.id)).toHaveLength(2);
    const answer = await send(turn.question!.options[0]!, null);
    expect(answer.outcome).toBe('receipt');
    expect(await cart(user.id)).not.toContainEqual([dear.id, 1]);
    expect(await cart(user.id)).toContainEqual([second.id, 1]);
  });
  it.each(['something cheaper', 'is there a cheaper one?', "don't take the cheaper one", 'take the cheaper one but spicy', 'తక్కువ ఇవ్వు', 'cheaper one from another kitchen'])('"%s" swaps nothing by code', async (message) => {
    const { user, send } = await talk({ diet: 'veg' });
    await add(user.id, dear.id);
    await send(message, ['Hm.']);
    expect(await cart(user.id)).toEqual([[dear.id, 1]]);
  });
});
