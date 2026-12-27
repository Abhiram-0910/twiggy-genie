import { describe, expect, it } from 'vitest';
import { asksElse } from '@/agent/order-question';
import { mayLower } from '@/agent/quantity';
import { addToCart, viewCart } from '@/server/cart';
import { placeOrder, previewOrder } from '@/server/checkout';
import { must } from '../server/helpers';
import { type Script, talk } from './fake';

const dish_id = 'D0618'; // Kadai Paneer, ₹272, dairy
const previewArgs = {} as Parameters<typeof previewOrder>[1];

describe('a question beside the bill', () => {
  it.each(['Shall I place it?', 'Should I place this order for you?', 'Kya main ise place kar doon?', 'क्या मैं ऑर्डर कर दूँ?', 'ఆర్డర్ చేయాలా?', 'Shall I?', 'Two of them. Okay?', 'Here it is.', ''])('"%s" is about the order', (text) => {
    expect(asksElse(text)).toBe(false);
  });
  it.each(['Shall I add a dessert too?', 'Would you like to order anything else?', 'Want a drink?', 'Here is the bill. Kuch aur order karna hai?', 'और कुछ ऑर्डर करना है?', 'ఇంకా ఏమైనా ఆర్డర్ చేయాలా?'])('"%s" is about something else', (text) => {
    expect(asksElse(text)).toBe(true);
  });
});

it.each([['take one off', true], ['remove 2 please', true], ['ek hata do', true], ['ఒకటి తీసేయ్', true], ['remove the onions', false], ['make it less spicy', false]])('"%s" may lower the quantity: %s', (message, expected) => {
  expect(mayLower(message)).toBe(expected);
});

describe('a rule named in the chat', () => {
  const byHand = async (message: string, script: Script | null = null) => {
    const { user, send, parts } = await talk({ budget: 500 });
    must(await addToCart(user.id, { dish_id, quantity: 1, replace_cart: false }));
    const { confirmation_id } = must(await previewOrder(user.id, previewArgs));
    await send(message, script);
    return { user, parts, order: await placeOrder(user.id, confirmation_id) };
  };

  it.each(['I am allergic to dairy.', 'vegan, no milk', 'My limit is 200 rupees.'])('"%s" ends a bill that was made by hand, also without a model', async (message) => {
    const { user, parts, order } = await byHand(message);
    expect(order).toMatchObject({ ok: false });
    expect(must(await viewCart(user.id)).item_count).toBe(1);
    expect(parts.some(({ type }) => type === 'data-cart')).toBe(true);
  });

  it('counts for the next bill by hand', async () => {
    const { user } = await byHand('I am allergic to dairy.');
    expect(await previewOrder(user.id, previewArgs)).toMatchObject({ ok: false, refusal: { code: 'ALLERGEN_CONFLICT' } });
  });

  it.each(['is it spicy?', 'thanks'])('"%s" names none, so the bill stays', async (message) => {
    expect((await byHand(message, ['Yes, 4 of 5.'])).order).toMatchObject({ ok: true });
  });
});

it('a question about the bill changes nothing, whatever the model tries', async () => {
  const { user, send } = await talk({ budget: 1500 });
  await send('two kadai paneer', [[['add_to_cart', { dish_id, quantity: 2 }]], [['preview_order']], 'Say yes.']);
  await send('why is the total so high?', [[['update_cart_item', { dish_id, quantity: 0 }]], [['add_to_cart', { dish_id: 'D0001' }]], 'Two dishes.']);
  expect(must(await viewCart(user.id)).items).toMatchObject([{ dish_id, quantity: 2 }]);
  expect(await send('yes', [[['place_order']], 'Placed.'])).toMatchObject({ outcome: 'receipt', order: null }); // it was no longer on the screen
  expect(await send('yes', null)).toMatchObject({ outcome: 'ordered', order: { total: 544 } });
});
