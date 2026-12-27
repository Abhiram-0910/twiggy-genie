import { describe, expect, it } from 'vitest';
import type { Language } from '@/agent/language';
import { LANGUAGES } from '@/agent/sentences';
import type { Receipt } from '@/contract';
import { billAloud, spokenIn } from '@/voice/sentences';
import { readRight } from '@/voice/yes';
import { addToCart } from '@/server/cart';
import { catalog } from '@/server/catalog';
import { must } from '../server/helpers';
import { bill, DISH, speak } from './helper';

const receipt = (items: [number, string][], total: number, kitchen: string, eta_minutes: number) => (
  { items: items.map(([quantity, name]) => ({ quantity, name })), total, restaurant: { name: kitchen }, delivery: { eta_minutes } } as Receipt
);
const BILLS = [
  receipt([[1, 'Kadai Paneer (Regular)']], 272, 'Curry Leaf', 25),
  receipt([[2, 'Masala Dosa (Large)'], [1, 'Gulab Jamun (Regular)']], 418, 'Tiffin House', 32),
  receipt([[1, 'Chole Bhature (Special)'], [2, 'Jeera Rice (Coastal) (Regular)'], [1, 'Rasmalai (Combo)']], 1064, 'Spice Route', 41),
] as const;
/** What the page would report after the voice read `text`, with one thing changed. */
const judge = (one: Receipt, language: Language, change = (text: string) => text) => {
  const text = billAloud(one, language);
  return readRight(change(text), { receipt_id: 'bill', text, read_at: null }, one.total, one.items);
};

describe.each(LANGUAGES)('%s: a bill counts as read only with every dish, its number, the total and the question', (language) => {
  it('read as it was written, also with lost spaces and "rupees" in place of the sign', () => {
    for (const one of BILLS) {
      expect(judge(one, language)).toBe(true);
      expect(judge(one, language, (text) => text.replace(/(\d) (?=\p{Lu})/gu, '$1').replace('Masala Dosa', 'MasalaDosa'))).toBe(true);
      expect(judge(one, language, (text) => text.replace(/₹(\d+)/, '$1 rupees'))).toBe(true);
    }
    expect(judge(BILLS[0], language, (text) => text.replace('1 Kadai', 'One Kadai'))).toBe(true);
  });
  it.each<[string, 0 | 1 | 2, (text: string) => string]>([
    ['a dish is missing', 1, (text) => text.replace(', 1 Gulab Jamun (Regular)', '')],
    ['another dish', 1, (text) => text.replace('Gulab Jamun', 'Rasmalai')],
    ['another number', 1, (text) => text.replace('2 Masala', '1 Masala')],
    ['numbers in each other’s place', 1, (text) => text.replace('2 Masala', '9 Masala').replace('1 Gulab', '2 Gulab').replace('9 Masala', '1 Masala')],
    ['twelve for two', 1, (text) => text.replace('2 Masala', '12 Masala')],
    ['no number', 0, (text) => text.replace('1 Kadai', 'Kadai')],
    ['another size', 0, (text) => text.replace('Regular', 'Large')],
    ['another total', 0, (text) => text.replace('272', '372')],
    ['no total', 0, (text) => text.replace('₹272', '')],
    ['one more dish', 0, (text) => text.replace('1 Kadai', '3 Naan, 1 Kadai')],
    ['how many there are is missing', 2, (text) => text.replace(/4 \S+: /, '')],
    ['another number of dishes', 2, (text) => text.replace(/4 (?=\S+: )/, '3 ')],
    ['the question is missing', 0, (text) => text.replace(/[^.।]+\?$/, '')],
    ['another question', 0, (text) => text.replace(/[^.।]+\?$/, 'Do you like it?')],
    ['cut off in the middle', 2, (text) => text.slice(0, text.length / 2)],
    ['nothing', 0, () => ''],
  ])('%s', (_, index, change) => {
    expect(change(billAloud(BILLS[index], language))).not.toBe(billAloud(BILLS[index], language));
    expect(judge(BILLS[index], language, change)).toBe(false);
  });
});

/** Word for word what gemini-4-live wrote down when it read three bills of the code in each language, 26 Dec 2026. */
it.each<[Language, 1 | 2, string]>([
  ['Hinglish', 1, 'Tiffin House se 2 MasalaDosa (Large), 1 Gulab Jamun (Regular), lagbhag 32 minute mein. Total ₹418 hai. Kya main order kar doon?'],
  ['Telugu', 1, 'Tiffin House నుండి 2Masala Dosa (Large), 1 Gulab Jamun (Regular), సుమారు 32 నిమిషాల్లో. మొత్తం ₹418. ఆర్డర్ చేయనా?'],
])('a real transcript in %s passes', (language, index, said) => expect(judge(BILLS[index], language, () => said)).toBe(true));

describe.each<[Language, string, string]>([
  ['English', 'I want kadai paneer', 'Yes'], ['Hinglish', 'mujhe kadai paneer chahiye', 'haan, order kar do'], ['Hindi', 'मुझे कड़ाई पनीर चाहिए', 'हाँ, ऑर्डर कर दो'], ['Telugu', 'నాకు కడాయి పనీర్ కావాలి', 'అవును, ఆర్డర్ చేయండి'],
])('%s: from the bill to the yes', (language, wish, yes) => {
  it('read right: the yes orders', async () => {
    const { say, read, orders } = await speak();
    expect((await say(wish, { script: bill() })).say!.text).toContain(spokenIn(language).bill('1 Kadai Paneer (Regular)', '', 0, 272).split('₹272')[1]!);
    expect(await read()).toBe(true);
    expect(await say(yes)).toMatchObject({ outcome: 'ordered' });
    expect(await orders()).toBe(1);
  });
  it('another dish read: Genie says so and waits for a tap', async () => {
    const { say, read, orders } = await speak();
    const { text } = (await say(wish, { script: bill() })).say!;
    expect(await read(text.replace('Kadai Paneer', 'Rogan Josh'))).toBe(false);
    const told = await say(yes);
    expect(told).toMatchObject({ outcome: 'receipt', say: { text: spokenIn(language).misread } });
    await read(text);
    await say(yes);
    expect(await orders()).toBe(0);
  });
});

describe('three dishes, and a question before the yes: the closing question names only how many there are', () => {
  async function asked() {
    const talk = await speak();
    const { restaurant_id } = catalog.dishes.find(({ id }) => id === DISH)!;
    const others = catalog.dishes.filter((dish) => dish.restaurant_id === restaurant_id && dish.id !== DISH).slice(0, 2);
    for (const { id } of others) must(await addToCart(talk.user.id, { dish_id: id, quantity: 1, replace_cart: false }));
    const first = await talk.say('I want kadai paneer', { script: bill() });
    expect(first.say!.text).toContain('3 dishes: ');
    expect(await talk.read()).toBe(true);
    const { text } = (await talk.say('Is it far away?', { script: ['It is not far.'] })).say!;
    expect(text).toMatch(/for 3 dishes, ₹\d+\?$/);
    return { ...talk, text };
  }
  it('read right: the yes brings the bill back to the screen, and the next one orders', async () => {
    const { say, read, orders } = await asked();
    expect(await read()).toBe(true);
    expect(await say('Yes')).toMatchObject({ outcome: 'receipt', order: null });
    expect(await orders()).toBe(0);
    expect(await read()).toBe(true);
    expect(await say('Yes')).toMatchObject({ outcome: 'ordered' });
    expect(await orders()).toBe(1);
  });
  it('another number of dishes was read: a tap', async () => {
    const { say, read, orders, text } = await asked();
    expect(await read(text.replace('3 dishes', '2 dishes'))).toBe(false);
    expect((await say('Yes')).say!.text).toBe(spokenIn('English').misread);
    expect(await orders()).toBe(0);
  });
});
