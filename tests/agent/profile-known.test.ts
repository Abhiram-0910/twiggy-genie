import { afterAll, describe, expect, it } from 'vitest';
import type { Profile } from '@/contract';
import { addToCart, updateCartItem, viewCart } from '@/server/cart';
import { languageOfUser, loadProfile, saveProfile } from '@/server/users';
import { must, pick } from '../server/helpers';
import { talk } from './fake';
import { DISH, speak } from '../voice/helper';

/** Lead-82, A3 and A4: a word that code does not know leads to a question, and a yes saves only over what the question named. */
const START = { city: 'Bengaluru', diet: 'veg', budget: 500, allergens: ['peanut'], address: null } as const;
/** `saved` at once, `asked` first and saved after a yes, `none`: neither. */
type Row = ['saved' | 'asked' | 'none', string, object?];
const ROWS: Record<'English' | 'Hindi' | 'Telugu' | 'Hinglish', Row[]> = {
  English: [
    ['saved', 'Hey Genie, could you change my city to Mumbai please?', { city: 'Mumbai' }],
    ['saved', 'Reduce my saved budget to 420.', { budget: 420 }],
    ['saved', 'Please include sesame in my allergies too', { unlabelled_allergies: ['sesame'] }],
    ['saved', "I've just moved to Delhi", { city: 'Delhi' }],
    ['asked', 'Set my budget to 300 unless the guests come', { budget: 300 }],
    ['asked', 'Set my budget to 200, just kidding', { budget: 200 }],
    ['asked', 'My wife wants my budget set to 250, change my budget to 250', { budget: 250 }],
    ['none', 'My flatmate told me to change my city to Pune.'],
    ['none', 'Should I lower my budget to 350?'],
    ['none', 'Is it possible to add dairy to my allergies?'],
  ],
  Hindi: [
    ['saved', 'कृपया मेरा शहर मुंबई कर दीजिए', { city: 'Mumbai' }],
    ['saved', 'मेरा बजट घटाकर ४०० कर दो', { budget: 400 }],
    ['saved', 'मेरी एलर्जी में तिल भी जोड़ दो', { unlabelled_allergies: ['sesame'] }],
    ['saved', 'मैं दिल्ली शिफ्ट हो गया हूँ', { city: 'Delhi' }],
    ['asked', 'अगले महीने से मेरा बजट ३०० कर दो', { budget: 300 }],
    ['asked', 'मेरा बजट २०० कर दो, मज़ाक कर रहा हूँ', { budget: 200 }],
    ['asked', 'क्या आप मेरा शहर पुणे कर सकते हैं?', { city: 'Pune' }],
    ['none', 'मेरी पत्नी कहती है मेरा बजट ३०० कर दो'],
    ['none', 'क्या मैं अपना शहर पुणे कर सकती हूँ?'],
    ['none', 'भाई ने बोला मेरी एलर्जी में दूध जोड़ दो'],
  ],
  Telugu: [
    ['saved', 'దయచేసి నా నగరాన్ని ముంబైకి మార్చండి', { city: 'Mumbai' }],
    ['saved', 'నా బడ్జెట్‌ను ౪౦౦కి తగ్గించండి', { budget: 400 }],
    ['saved', 'నా అలర్జీలలో నువ్వులు కూడా చేర్చండి', { unlabelled_allergies: ['sesame'] }],
    ['saved', 'నేను ఢిల్లీకి మారాను', { city: 'Delhi' }],
    ['asked', 'వచ్చే నెల నుండి నా బడ్జెట్ ౩౦౦ చేయండి', { budget: 300 }],
    ['asked', 'నా బడ్జెట్ ౨౦౦ చేయండి, సరదాగా అన్నాను', { budget: 200 }],
    ['asked', 'వీలైతే నా నగరాన్ని పుణేకి మార్చండి', { city: 'Pune' }],
    ['none', 'మా అమ్మ నా బడ్జెట్ ౩౦౦ చేయమంది'],
    ['none', 'నా నగరాన్ని పుణేకి మార్చగలనా?'],
    ['none', 'నా అలర్జీలలో పాలు చేర్చమని డాక్టర్ చెప్పారు'],
  ],
  Hinglish: [
    ['saved', 'Please mera shehar Mumbai kar dijiye', { city: 'Mumbai' }],
    ['saved', 'Mera budget ghata kar 400 kar do', { budget: 400 }],
    ['saved', 'Meri allergy mein til bhi jod do', { unlabelled_allergies: ['sesame'] }],
    ['saved', 'Main Delhi shift ho gayi hoon', { city: 'Delhi' }],
    ['asked', 'Agle mahine se mera budget 300 kar do', { budget: 300 }],
    ['asked', 'Mera budget 200 kar do, mazaak kar raha hoon', { budget: 200 }],
    ['asked', 'Kya aap mera shehar Pune kar sakte hain?', { city: 'Pune' }],
    ['none', 'Meri biwi kehti hai mera budget 300 kar do'],
    ['none', 'Kya main apna shehar Pune kar sakti hoon?'],
    ['none', 'Bhai ne bola meri allergy mein doodh jod do'],
  ],
};
const YES = { English: 'Yes', Hindi: 'हाँ', Telugu: 'అవును', Hinglish: 'Haan' } as const;
const counts = { sentences: 0, wrong_saves: 0, needless_questions: 0, lost_wishes: 0 };

describe('ten new sentences for each language', () => {
  for (const [language, rows] of Object.entries(ROWS) as [keyof typeof ROWS, Row[]][]) {
    it.each(rows)(`${language}, %s: %s`, async (kind, words, after = {}) => {
      const { user, say } = await speak({ ...START, allergens: [...START.allergens] });
      const before = (await loadProfile(user.id))!;
      const wanted = { ...before, ...after } as Profile;
      const turn = await say(words, { heard: null, script: ['Fine.', 'Fine.'] });
      const now = (await loadProfile(user.id))!;
      const [asked, stored] = [turn.question !== null, JSON.stringify(now) !== JSON.stringify(before)];
      counts.sentences += 1;
      counts.wrong_saves += Number(stored && kind !== 'saved');
      counts.needless_questions += Number(asked && kind !== 'asked');
      counts.lost_wishes += Number(!asked && !stored && kind !== 'none');
      expect([asked, now]).toEqual([kind === 'asked', kind === 'saved' ? wanted : before]);
      if (kind !== 'asked') return;
      await say(YES[language], { heard: null });
      expect(await loadProfile(user.id)).toEqual(wanted);
    });
  }
  afterAll(() => { console.info('Forty new sentences', JSON.stringify(counts)); });
});

describe('a question counts only for what it named', () => {
  it.each([
    ['a budget that another tab changed', 'Raise my budget to 800', { budget: 300 }, /₹800 instead of ₹300/, { budget: 800 }],
    ['another allergy came in', 'Remove peanuts from my allergies', { allergens: ['peanut', 'dairy'] }, /dairy instead of/, { allergens: ['dairy'] }],
    ['all allergies, and one came in', 'Clear all my allergies', { allergens: ['peanut', 'egg'] }, /egg instead of/, { allergens: ['egg'] }],
    ['a new list, and one came in', 'Change my allergies to sesame', { allergens: ['peanut', 'egg'] }, /egg, sesame instead of/, { allergens: ['egg'], unlabelled_allergies: ['sesame'] }],
  ])('%s: asked again with the values of now, in both orders', async (_, words, other, again, after) => {
    for (const otherFirst of [false, true]) {
      const { user, say } = await speak({ ...START, allergens: [...START.allergens] });
      const elsewhere = async () => { const own = (await loadProfile(user.id))!; await saveProfile(user.id, { city: own.city, diet: own.diet, address: null, budget: own.budget, allergens: own.allergens, ...other }); };
      if (otherFirst) await elsewhere();
      const first = await say(words, { heard: null });
      expect(first.outcome).toBe('question');
      if (!otherFirst) {
        await elsewhere();
        const second = await say('Yes', { heard: null });
        expect(second).toMatchObject({ outcome: 'question', usage: { model: null } });
        expect(second.question!.question).toMatch(again);
        expect(await loadProfile(user.id)).toMatchObject(other);
        await say('Yes', { heard: null });
        expect(await loadProfile(user.id)).toMatchObject(after);
      }
    }
  });
  it('two tabs add a different allergy at the same moment: both stand', async () => {
    const one = await speak({ ...START, allergens: [] });
    const two = await talk({}, one.user);
    await Promise.all([one.say('Add sesame to my allergies', { heard: null }), two.send('Add dairy to my allergies', null)]);
    expect(await loadProfile(one.user.id)).toMatchObject({ allergens: ['dairy'], unlabelled_allergies: ['sesame'] });
  });
  it('the cart of the old city was changed: asked again, and the second yes empties it', async () => {
    const { user, say } = await speak({ ...START, allergens: [] });
    must(await addToCart(user.id, { dish_id: DISH, quantity: 1, replace_cart: false }));
    expect((await say('Change my city to Pune', { heard: null })).question!.question).toMatch(/cart/);
    must(await updateCartItem(user.id, { dish_id: DISH, quantity: 2 }));
    expect(await say('Yes', { heard: null })).toMatchObject({ outcome: 'question' });
    expect(must(await viewCart(user.id)).items).toHaveLength(1);
    await say('Yes', { heard: null });
    expect(must(await viewCart(user.id)).items).toHaveLength(0);
  });
  it('a cart of the new city stays, and he is told', async () => {
    const { user, say } = await speak({ ...START, allergens: [] });
    must(await addToCart(user.id, { dish_id: DISH, quantity: 1, replace_cart: false }));
    await say('Change my city to Pune', { heard: null });
    must(await addToCart(user.id, { dish_id: pick((dish, open, city) => open && city === 'Pune' && dish.veg_type === 'veg').id, quantity: 1, replace_cart: true }));
    expect((await say('Yes', { heard: null })).text).toBe('Your cart has changed and can be delivered in Pune, so it stays.');
  });
  it('a language beside a looser rule stands in the question, and a no leaves both', async () => {
    const { user, say } = await speak({ ...START, allergens: ['peanut'] });
    expect((await say('Remove peanut from my allergies. Speak in Telugu from now on.', { heard: null })).question!.question).toContain('తెలుగు');
    await say('No', { heard: null });
    expect([await languageOfUser(user.id), (await loadProfile(user.id))!.allergens]).toEqual(['auto', ['peanut']]);
  });
});

it('an answer to "which city?" is a value and nothing else', async () => {
  for (const words of ['Is Mumbai served?', 'my brother lives in Mumbai', 'Mumbai has better vada pav', 'not Mumbai']) {
    const { user, say } = await speak(START as never);
    await say('Change my city to Goa', { heard: null });
    await say(words, { heard: null, script: ['Fine.', 'Fine.'] });
    expect((await loadProfile(user.id))!.city, words).toBe('Bengaluru');
  }
});
