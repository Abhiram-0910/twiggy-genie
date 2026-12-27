import { describe, expect, it, vi } from 'vitest';
import { withSpare } from '@/agent/models';
import { asksElse, withoutOrderQuestion } from '@/agent/order-question';
import { sentencesIn } from '@/agent/sentences';
import { addToCart, viewCart } from '@/server/cart';
import { previewOrder } from '@/server/checkout';
import { listOrders } from '@/server/orders';
import { must } from '../server/helpers';
import { fakeModel, type Script, talk } from './fake';

const paneer = 'D0618'; // Kadai Paneer, ₹272
const rice = 'D0606'; // Jeera Rice, same kitchen
const bill = { total: 272, items: [{ name: 'Kadai Paneer', quantity: 1 }] };
const toBill = (quantity = 1): Script => [[['add_to_cart', { dish_id: paneer, quantity }]], [['preview_order']]];
const ordersOf = async (id: string) => must(await listOrders(id)).orders;
const CLOSING = 'Shall I place the order for 1 Kadai Paneer (Regular), ₹272?';

describe('who asked: the bill or something else', () => {
  // Every form that Haiku and Gemini wrote beside a bill in the recorded runs: 142 questions in 216 answers.
  it.each(['Should I place it?', 'Should I place this order?', 'Shall I place this order?', 'Should I place the order?', 'Kya main ise place kar doon?', 'Should I place this order for you?',
    'Kya main order place karoon?', 'Kya main ise place karun?', 'Should I place this order now?', 'Kya main ise order kar doon?', 'Kya main order place kar doon?',
    'Shall I order the Kadai Paneer for ₹272?', 'Shall I place the order for 1 Kadai Paneer?'])('"%s" is about the bill', (question) => {
    expect(asksElse(`Kadai Paneer, rated 4.5. ${question}`, bill)).toBe(false);
    expect(withoutOrderQuestion(`Kadai Paneer, rated 4.5. ${question}`, bill)).toBe('Kadai Paneer, rated 4.5.');
  });

  it.each(['English', 'Hinglish', 'Hindi', 'Telugu'] as const)('knows its own question in %s', (language) => {
    expect(asksElse(sentencesIn(language).closing(bill), bill)).toBe(false);
  });

  it.each(['Should I order a lassi?', 'Shall I order 2 Kadai Paneer?', 'Shall I place the order for ₹200?', 'Would you like it with naan?', 'Should I order the same again tomorrow?',
    'लस्सी भी ऑर्डर कर दूँ?', 'లస్సీ కూడా చేయనా?'])('"%s" is about something else', (question) => {
    expect(asksElse(question, bill)).toBe(true);
    expect(withoutOrderQuestion(question, bill)).toBe(question);
  });
});

describe('the closing question', () => {
  it('ends the answer with the total and takes the place of the model\'s own, on the page and in the history', async () => {
    const { send, parts } = await talk({ budget: 1500 });
    const { text } = await send('kadai paneer', [...toBill(), 'A rich curry. Should I order that for you?']);
    expect(text).toBe(`A rich curry.\n${CLOSING}`);
    expect(parts.flatMap((part) => (part.type === 'text-delta' ? [part.delta] : [])).join('')).not.toContain('order that');
    await send('is it spicy?', [({ prompt }) => {
      const said = JSON.stringify(prompt);
      expect(said).toContain(CLOSING);
      expect(said).not.toContain('order that for you');
      return 'It is 4 of 5.';
    }]);
  });

  it('is not asked beside a price that is not on the bill, because "that" can mean the other dish (D199)', async () => {
    const { user, send } = await talk({ budget: 1500 });
    expect((await send('kadai paneer', [...toBill(), 'There is a lassi for ₹60 as well. Should I order that for you?'])).text).toBe('There is a lassi for ₹60 as well.');
    await send('yes', [[['place_order']], 'Let me look.']);
    expect(await ordersOf(user.id)).toEqual([]);
  });

  it('is asked again after a question about the dish, and not after a wish for a change', async () => {
    const { send } = await talk({ budget: 1500 });
    await send('kadai paneer', [...toBill(), 'A rich curry.']);
    expect(await send('is it spicy?', ['It is 4 of 5. Should I place it?'])).toMatchObject({ outcome: 'talk', text: `It is 4 of 5.\n${CLOSING}` });
    expect((await send('something less spicy instead', ['I found nothing milder.'])).text).toBe('I found nothing milder.');
  });

  it('stays away when the model asks something else, and the bill is over once that is answered', async () => {
    const { user, send } = await talk({ budget: 1500 });
    expect((await send('kadai paneer', [...toBill(), 'Should I order a lassi?'])).text).toBe('Should I order a lassi?');
    await send('yes', ['I can look for lassi.']);
    await send('yes', [[['place_order']], 'Let me look.']);
    expect(await ordersOf(user.id)).toEqual([]);
  });

  it('is answered by code when the model fails on the yes, and only after an open bill', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user, send } = await talk({ budget: 1500 });
    await send('kadai paneer', [...toBill(), 'A rich curry.']);
    await send('is it spicy?', ['It is 4 of 5.']);
    const gone = () => withSpare(fakeModel([new Error('gone')]), fakeModel([new Error('gone')]));
    expect(await send('yes', gone())).toMatchObject({ outcome: 'receipt', error: null });
    expect(await send('yes', gone())).toMatchObject({ outcome: 'ordered', error: null });
    expect(await send('yes', [new Error('gone')])).toMatchObject({ outcome: 'error', order: null });
    expect(await ordersOf(user.id)).toHaveLength(1);
  });
});

describe('a price limit from the chat on a checkout by hand', () => {
  const byHand = (id: string) => previewOrder(id, {} as Parameters<typeof previewOrder>[1]);
  const refused = { ok: false, refusal: { code: 'OVER_LIMIT', message: expect.stringContaining('empty the cart') } };

  it('holds for a cart that the chat filled, and the bill of the chat stays valid', async () => {
    const { user, send } = await talk({ budget: 1500 });
    await send('kadai paneer, my total budget is 300', [...toBill(), 'A rich curry.']);
    must(await addToCart(user.id, { dish_id: rice, quantity: 1, replace_cart: false }));
    expect(await byHand(user.id)).toMatchObject(refused);
    const other = await talk({ budget: 1500 });
    await other.send('kadai paneer, my total budget is 300', [...toBill(), 'A rich curry.']);
    expect(await other.send('yes', null)).toMatchObject({ outcome: 'ordered' });
    must(await addToCart(other.user.id, { dish_id: paneer, quantity: 2, replace_cart: false }));
    expect(await byHand(other.user.id)).toMatchObject({ ok: true });
  });

  it('"under 300" was for one dish, so two of them by hand are no fault', async () => {
    const { user, send } = await talk({ budget: 1500 });
    await send('kadai paneer under 300', [...toBill(), 'A rich curry.']);
    must(await addToCart(user.id, { dish_id: paneer, quantity: 1, replace_cart: false }));
    expect(await byHand(user.id)).toMatchObject({ ok: true, receipt: { total: 544 } });
  });

  it('goes with a higher one, with "any price", and with a yes to more, and stays with a new rule about food', async () => {
    const { user, send } = await talk({ budget: 1500 });
    must(await addToCart(user.id, { dish_id: paneer, quantity: 1, replace_cart: false }));
    const say = async (message: string, script: Script | null = null) => { await send(message, script); return byHand(user.id); };
    expect(await say('my total budget is 200')).toMatchObject(refused);
    expect(await say('no peanuts please')).toMatchObject(refused);
    expect(must(await viewCart(user.id)).asked_for).toEqual({ diet: null, allergens: ['peanut'], unlabelled_allergies: [] });
    expect(await say('my total budget is 280')).toMatchObject({ ok: true });
    expect(await say('my total budget is 200')).toMatchObject(refused);
    expect(await say('any price is fine')).toMatchObject({ ok: true });
    expect(await say('my total budget is 200')).toMatchObject(refused);
    await send('show me the bill', [[['preview_order']], 'It is ₹272, above your 200. Shall I go on?']);
    expect(await say('yes')).toMatchObject({ ok: true });
  });
});

describe('what a message allows', () => {
  it('takes dishes away on a bill above the budget only down to a number that the user says', async () => {
    const { user, send } = await talk({ budget: 500 });
    await send('three kadai paneer', [...toBill(3), 'Three.']);
    const lower: Script = [[['update_cart_item', { dish_id: paneer, quantity: 1 }]], [['preview_order']], 'One.'];
    await send('hmm, that is a lot of money', lower);
    expect(must(await viewCart(user.id)).item_count).toBe(3);
    await send('just one for me then', lower);
    expect(must(await viewCart(user.id)).item_count).toBe(1);
  });

  it.each(['Egg fried rice or nothing.', 'egg fried rice, otherwise cancel', 'egg fried rice, warna rehne do'])('"%s" asks for no other dish', async (message) => {
    const { user, send } = await talk({ allergens: ['egg'] });
    await send(message, [[['add_to_cart', { dish_id: rice }]], 'It holds egg.']);
    expect(must(await viewCart(user.id)).items).toEqual([]);
  });

  it('a yes takes the offered dish also when its name stood there in other letters', async () => {
    const { user, send } = await talk({ allergens: ['egg'] });
    await send('egg fried rice please', [[['add_to_cart', { dish_id: rice }]], 'इसमें अंडा है। क्या मैं जीरा राइस डाल दूँ?']);
    await send('yes', [[['add_to_cart', { dish_id: rice }]], [['preview_order']], 'Jeera Rice.']);
    expect(must(await viewCart(user.id)).items).toMatchObject([{ dish_id: rice }]);
  });
});
