import { describe, expect, it } from 'vitest';
import { readCuisines } from '@/agent/cuisines';
import { mayLower, readQuantity } from '@/agent/quantity';
import { viewCart } from '@/server/cart';
import { catalog } from '@/server/catalog';
import { must } from '../server/helpers';
import { talk } from './fake';

const BRIEF = "order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian";
const spicy = 'D0618'; // Kadai Paneer, 272 rupees
const receiptOf = [[['add_to_cart', { dish_id: spicy }]], [['preview_order']], 'Shall I place it?'] as never;
const set = (quantity: number) => ['update_cart_item', { dish_id: spicy, quantity }];

describe('the quantity that the user names stays', () => {
  it.each([
    ['set to three and taken back after the preview', [[set(3)], [['preview_order']], [set(1)], [['preview_order']], 'One, so it stays in your budget. Shall I place it?']],
    ['never set to three at all', [[set(1)], [['preview_order']], 'Shall I place it?']],
    ['set to three and taken back before the preview', [[set(3)], [set(2)], [['preview_order']], 'Shall I place it?']],
  ])('above the budget: %s', async (_name, script) => {
    const { user, send } = await talk({ budget: 500 });
    await send('kadai paneer', receiptOf);
    const turn = await send('make it three', script as never);
    expect(turn).toMatchObject({ outcome: 'receipt', receipt: { receipt: { total: 816, items: [{ quantity: 3 }], second_question: { needed: true } } } });
    expect(must(await viewCart(user.id)).item_count).toBe(3);
    expect(await send('yes', [])).toMatchObject({ outcome: 'second_question', order: null });
    expect(await send('yes', [])).toMatchObject({ outcome: 'ordered', order: { total: 816 } });
  });

  it('is not lowered for money either when the words are not known', async () => {
    const { user, send } = await talk({ budget: 500 });
    await send('kadai paneer', receiptOf);
    const turn = await send('we are three people tonight', [[set(3)], [['preview_order']], [set(1)], 'Shall I place it?'] as never);
    expect(turn.receipt?.receipt.total).toBe(816);
    expect(must(await viewCart(user.id)).item_count).toBe(3);
  });

  it('lets a dish go in a swap, and fewer when the user asks for fewer', async () => {
    const { user, send } = await talk({ budget: 500 });
    await send('kadai paneer', receiptOf);
    await send('make it three', [[set(3)], [['preview_order']], 'Shall I?'] as never);
    expect((await send('make it one', [[set(1)], [['preview_order']], 'Shall I?'] as never)).receipt?.receipt.total).toBe(272);
    await send('as many as fit my budget', [[set(2)], [['preview_order']], [set(1)], [['preview_order']], 'Shall I?'] as never);
    expect(must(await viewCart(user.id)).item_count).toBe(1);
    await send('make it two, but something else', [[set(0)], 'Which one?'] as never);
    expect(must(await viewCart(user.id)).item_count).toBe(0);
  });

  it('is not forced on a second dish when the message names a number for each', async () => {
    const { user, send } = await talk({ budget: 5000 });
    const second = catalog.dishes.find((dish) => dish.restaurant_id === 'R025' && dish.id !== spicy)!.id;
    await send('kadai paneer and another one', [[['add_to_cart', { dish_id: spicy }], ['add_to_cart', { dish_id: second }]], 'Both are in.'] as never);
    for (const message of ['paneer do kar do aur dal teen kar do', 'the second one: teen kar do']) {
      await send(message, [[set(message.startsWith('paneer') ? 2 : 1), ['update_cart_item', { dish_id: second, quantity: 3 }]], [['preview_order']], 'Shall I?'] as never);
      expect(must(await viewCart(user.id)).items.find(({ dish_id }) => dish_id === second)?.quantity).toBe(3);
    }
    expect(must(await viewCart(user.id)).items.find(({ dish_id }) => dish_id === spicy)?.quantity).toBe(1);
  });

  it.each([
    ['make it three', 3], ['Make it 3 please', 3], ['yes, but make it two', 2], ['change it to four', 4], ['set the quantity to 2', 2], ['three please', 3], ['2', 2],
    ['teen kar do', 3], ['haan lekin do kar do', 2], ['Ek aur kar do, total do.', 2], ['तीन कर दो', 3], ['इसे २ कर दीजिए', 2],
    ['moodu cheyyi', 3], ['మూడు చేయండి', 3], ['దీన్ని ౨ చెయ్యి', 2],
    ['make it two more', undefined], ['aur do kar do', undefined], ['order kar do', undefined], ['make it 30 minutes', undefined], ['make it 300', undefined],
    ['make it 15 minutes', undefined], ['make it three if it fits my budget, otherwise one', undefined], ['make it less spicy', undefined], ['total 15 minutes', undefined],
    ['rendu inka cheyyi', undefined], ['make it one less', undefined], ['make it 0', undefined],
    ['naan do kar do aur dal teen kar do', undefined],
  ])('"%s" is %s', (message, quantity) => { expect(readQuantity(message)).toBe(quantity); });

  it.each([['make it three', false], ['for three people', false], ['make it cheaper', true], ['as many as fit', true], ['thoda kam karo', true]])(
    '"%s": may Genie lower it for money? %s', (message, may) => { expect(mayLower(message)).toBe(may); });
});

describe('a cuisine that nobody named', () => {
  const search = (args: object) => [[['search_restaurants', args]], 'Here is one.'] as never;
  const cuisineIn = async (message: string, cuisine: string) => {
    const { send } = await talk();
    return (await send(message, search({ cuisine }))).tool_calls[0]?.args.cuisine;
  };

  it('is dropped for the sentence of the brief, so every fitting dish is found', async () => {
    const free = (await (await talk()).send(BRIEF, search({ min_spice: 3 }))).searches[0]!;
    for (const extra of [{ cuisine: 'South Indian' }, { cuisine: 'north indian' }, { query: 'North Indian' }]) {
      const turn = await (await talk()).send(BRIEF, search({ min_spice: 3, ...extra }));
      expect(turn.tool_calls[0]).toMatchObject({ ok: true });
      expect(turn.tool_calls[0]!.args).not.toHaveProperty(Object.keys(extra)[0]!);
      expect(turn.searches[0]!.fitting_dishes).toBe(free.fitting_dishes);
    }
  });

  it.each([
    ['something Chinese please', 'Chinese'], ['kuch meetha chahiye', 'Desserts'], ['मुझे दक्षिण भारतीय खाना चाहिए', 'South Indian'], ['మంచి చైనీస్ కావాలి', 'Chinese'],
    ['dakshina bharata vantalu kavali', 'South Indian'],
  ])('stays for "%s"', async (message, cuisine) => {
    expect(await cuisineIn(message, cuisine)).toBe(cuisine);
    expect(await cuisineIn(message, 'Seafood')).toBeUndefined();
  });

  it('stays for the rest of the chat, and when it answers a question of Genie', async () => {
    const { send } = await talk();
    await send('dinner for my family', [[['ask_user', { question: 'What would you like?', options: ['South Indian', 'Chinese'] }]]]);
    expect((await send('South Indian', search({ cuisine: 'South Indian' }))).tool_calls[0]!.args.cuisine).toBe('South Indian');
    expect((await send('and under 200', search({ cuisine: 'South Indian' }))).tool_calls[0]!.args.cuisine).toBe('South Indian');
    expect((await send('and spicy', search({ cuisine: 'Chinese' }))).tool_calls[0]!.args).not.toHaveProperty('cuisine');
  });

  it('counts a yes to the one cuisine that Genie asked about, and no other answer', async () => {
    const yes = await talk();
    await yes.send('something spicy for dinner', ['Shall I look for Chinese?']);
    expect((await yes.send('ok', search({ cuisine: 'Chinese' }))).tool_calls[0]!.args.cuisine).toBe('Chinese');
    const no = await talk();
    await no.send('something spicy for dinner', ['Shall I look for Chinese?']);
    expect((await no.send('no, just spicy', search({ cuisine: 'Chinese' }))).tool_calls[0]!.args).not.toHaveProperty('cuisine');
  });

  it.each([
    ['chinese or south indian', ['Chinese', 'South Indian']], ['biriyani under 200', ['Biryani']], ['Punjabi khana', ['North Indian']], ['उत्तर भारतीय', ['North Indian']],
    ['చైనీస్ లేదా బిర్యానీ', ['Biryani', 'Chinese']], ['chai bina chini', []], ['चाय बिना चीनी', []], ['sweet corn soup', []], ['masala dosa', []], [BRIEF, []],
  ])('"%s" names %j', (message, cuisines) => { expect(readCuisines(message)).toEqual(cuisines); });
});
