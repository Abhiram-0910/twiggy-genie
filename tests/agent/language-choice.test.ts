import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { languageOf, languageSpoken, type Language } from '@/agent/language';
import { CHOSEN, languageWish } from '@/agent/language-wish';
import { LANGUAGES } from '@/agent/sentences';
import { GET, PUT } from '@/app/api/language/route';
import type { AnswerLanguage } from '@/contract/policy';
import { db } from '@/db/client';
import { cart } from '@/db/schema';
import { viewCart } from '@/server/cart';
import { createTestUser } from '@/server/tokens';
import { languageOfUser, saveLanguage } from '@/server/users';
import { must } from '../server/helpers';
import { bill, speak } from '../voice/helper';
import { type Script, talk } from './fake';

const SCRIPT: Record<Language, RegExp> = { English: /^[^\p{Script=Devanagari}\p{Script=Telugu}]*$/u, Hinglish: /\b(?:hai|nahi|main|kar|hua|mein|haan)\b/i, Hindi: /\p{Script=Devanagari}/u, Telugu: /\p{Script=Telugu}/u };
const CHOICES = (Object.keys(CHOSEN) as AnswerLanguage[]).map((choice) => [choice, CHOSEN[choice]!] as const);
const toBill: Script = [[['add_to_cart', { dish_id: 'D0618' }]], [['preview_order']], 'Good.'];

describe('"reply in Telugu"', () => {
  it.each([
    ['Reply in Telugu', 'te'], ['please answer in Telugu from now on', 'te'], ['can you talk to me in Hindi?', 'hi'], ['switch to English please', 'en'], ['Telugu please', 'te'], ['speak Hinglish', undefined], ['reply in Hinglish', 'hinglish'],
    ['hindi mein baat karo', 'hi'], ['mujhse telugu me bolo', 'te'], ['हिंदी में जवाब दो', 'hi'], ['अब से अंग्रेज़ी में बोलो', 'en'], ['telugu lo matladu', 'te'], ['తెలుగులో చెప్పండి', 'te'], ['నాకు హిందీలో సమాధానం ఇవ్వండి', 'hi'],
    ['answer in the language I speak', 'auto'], ["don't reply in Telugu", undefined], ['do you have telugu biryani?', undefined], ['order something in English style', undefined],
  ])('%s', (message, choice) => expect(languageWish(message)?.choice).toBe(choice));
  it('knows when it is the whole message', () => {
    expect(languageWish('Genie, please reply in Telugu')?.only).toBe(true);
    expect(languageWish('kadai paneer please, and reply in Telugu')).toMatchObject({ only: false, rest: 'kadai paneer please, and' });
  });

  it('is stored, said in the new language, and leaves cart, rules and bill as they are', async () => {
    const { user, send } = await talk({ budget: 3000 });
    const shown = await send('kadai paneer, no peanuts', toBill);
    const row = async () => (await db.select().from(cart).where(eq(cart.user_id, user.id)))[0]!;
    const before = [await row(), must(await viewCart(user.id))];
    const turn = await send('Reply in Telugu', []);
    expect(turn.text).toBe('ఇక నుంచి తెలుగులో సమాధానం ఇస్తాను, పేజీ కూడా తెలుగులో ఉంటుంది. 1 Kadai Paneer (Regular) ఆర్డర్ చేయనా, ₹272?');
    expect(turn.receipt).toEqual(shown.receipt);
    expect([await row(), must(await viewCart(user.id))]).toEqual(before);
    expect(await languageOfUser(user.id)).toBe('te');
    const placed = await send('yes', []);
    expect(placed.order?.total).toBe(272);
    expect(placed.text).toMatch(SCRIPT.Telugu);
  });
  it('without a bill it is one sentence, and what was asked before stays asked', async () => {
    const { send } = await talk({ budget: 3000 });
    await send('milk and me are not friends');
    const turn = await send('hindi mein baat karo', []);
    expect(turn.text).toBe('अब से मैं हिंदी में जवाब दूँगा, और पेज भी हिंदी में है।');
    expect(turn.question).toMatchObject({ question: 'क्या मैं दूध (डेयरी) वाली हर चीज़ छोड़ दूँ?' });
    await send('नहीं, चलेगा', ['ठीक है।']);
    expect((await send('kadai paneer please', toBill)).receipt?.receipt.total).toBe(272);
  });
  it('beside a wish the wish goes on, without a needless question', async () => {
    const { user, send } = await talk({ budget: 3000 });
    const turn = await send('kadai paneer please, and reply in Telugu', [({ prompt }) => { expect(JSON.stringify(prompt)).toContain('Telugu, in Telugu script'); return [['add_to_cart', { dish_id: 'D0618' }]]; }, [['preview_order']], 'సరే.']);
    expect(turn.receipt?.receipt.total).toBe(272);
    expect(await languageOfUser(user.id)).toBe('te');
  });
});

describe('the chosen language', () => {
  it.each(CHOICES)('%s holds for the model, the questions, the closing question, a refusal and an error', async (choice, language) => {
    const { user, send } = await talk({ budget: 3000 });
    await saveLanguage(user.id, choice);
    const nice = await send('something nice', []);
    expect(nice.question?.question).toMatch(SCRIPT[language]);
    const turn = await send('kadai paneer chahiye', [({ prompt }) => { expect(JSON.stringify(prompt)).toMatch(new RegExp(`answer_in\\\\+":\\\\+"${language}`)); return [['add_to_cart', { dish_id: 'D0618' }]]; }, [['preview_order']], 'Good.']);
    expect(turn.text).toMatch(SCRIPT[language]);
    expect(turn.text).toContain('₹272');
    await db.update(cart).set({ version: 999 }).where(eq(cart.user_id, user.id));
    expect((await send('yes', [])).text).toMatch(SCRIPT[language]);
    expect((await send('and now?', null)).error?.message).toMatch(SCRIPT[language]);
    expect((await send('milk and me are not friends', [])).question?.question).toMatch(SCRIPT[language]);
  });
  it('auto follows the language of each message, as before', async () => {
    const { send } = await talk();
    expect((await send('कुछ अच्छा खिलाओ', [])).question?.question).toMatch(SCRIPT.Hindi);
    expect(languageOf('naku dosa kavali')).toBe('Telugu');
  });

  const YES: Record<Language, string> = { English: 'yes, place the order', Hinglish: 'haan, order kar do', Hindi: 'हाँ, ऑर्डर कर दो', Telugu: 'అవును, ఆర్డర్ చేయండి' };
  it.each(CHOICES)('%s: the bill is read in it, compared with the total, and a yes in any language orders', async (choice, language) => {
    for (const said of LANGUAGES) {
      const chat = await speak({ budget: 1000 });
      await saveLanguage(chat.user.id, choice);
      const turn = await chat.say('I want kadai paneer', { script: bill() });
      expect(turn.say?.text).toMatch(SCRIPT[language]);
      const { text } = (await chat.stateOf()).aloud!;
      expect(await chat.read(text.replace('₹272', '₹172')), 'another total').toBe(false);
      expect(await chat.read(text.replace(/₹272/, ' ')), 'no total').toBe(false);
      expect(await chat.read(text)).toBe(true);
      expect((await chat.say(YES[said])).order?.total, `${choice}, yes in ${said}`).toBe(272);
    }
  });
  it.each(CHOICES)('%s: a wrong total was read, so a spoken yes orders nothing', async (choice) => {
    const chat = await speak({ budget: 1000 });
    await saveLanguage(chat.user.id, choice);
    await chat.say('I want kadai paneer', { script: bill() });
    await chat.read((await chat.stateOf()).aloud!.text.replace('₹272', '₹172'));
    await chat.say('yes');
    expect(await chat.orders()).toBe(0);
  });
});

it('GET and PUT /api/language: the own one only, five values, auto at first', async () => {
  const made = must(await createTestUser({ city: 'Bengaluru', diet: 'veg', allergens: [], budget: null, address: null }, 'test'));
  const ask = (method: string, body?: object, token = made.token) => (method === 'GET' ? GET : PUT)(new Request('http://localhost/api/language', { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, ...(body && { body: JSON.stringify(body) }) }), { params: Promise.resolve({ id: '' }) } as never);
  expect(await (await ask('GET')).json()).toEqual({ ok: true, language: 'auto' });
  expect(await (await ask('PUT', { language: 'te' })).json()).toEqual({ ok: true, language: 'te' });
  expect(await (await ask('GET')).json()).toEqual({ ok: true, language: 'te' });
  expect((await ask('PUT', { language: 'fr' })).status).toBe(400);
  expect((await ask('PUT', { language: 'te' }, 'nobody')).status).toBe(401);
});

describe('the language of a spoken message', () => {
  it.each<[string, { heard?: string; language?: 'English' | 'Hinglish' | 'Hindi' | 'Telugu' }, string]>([
    ['I want kadai paneer.', { heard: 'నాకు కడాయి పనీర్ కావాలి', language: 'Telugu' }, 'Telugu'], ['I want kadai paneer.', { heard: 'naku kadai paneer kavali', language: 'Telugu' }, 'Telugu'],
    ['I want kadai paneer.', { heard: 'मुझे कड़ाही पनीर चाहिए', language: 'Hindi' }, 'Hindi'], ['Place the order.', { heard: 'order kar do', language: 'Hinglish' }, 'Hinglish'],
    // One sign alone is not enough: an English sentence in other letters, or a wrong name for the language.
    ['Place the order.', { heard: 'प्लेस द ऑर्डर', language: 'English' }, 'English'], ['I want kadai paneer.', { heard: 'I want kadai paneer', language: 'Hinglish' }, 'English'], ['I want kadai paneer.', { language: 'Telugu' }, 'English'],
    // What he wrote or what was handed over in his own language counts first.
    ['mujhe kadai paneer chahiye', { heard: 'I want kadai paneer', language: 'English' }, 'Hinglish'],
  ])('%s %j: %s', (message, spoken, language) => {
    expect(languageSpoken(message, spoken)).toBe(language);
  });
});
