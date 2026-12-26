import { describe, expect, it } from 'vitest';
import { profileWish } from '@/agent/profile-wish';
import { CITIES, type ProfileInput } from '@/contract';
import { addToCart, rulesOnCart, viewCart } from '@/server/cart';
import { catalog } from '@/server/catalog';
import { languageOfUser, loadProfile } from '@/server/users';
import { bill, DISH, speak } from '../voice/helper';
import { must } from '../server/helpers';

/** D327: Genie changes the profile when the user says so. The value must stand in his own words, and what lets more through is asked back. */
type Way = 'typed' | 'live' | 'microphone';
const WAYS: Way[] = ['typed', 'live', 'microphone'];
const how = (way: Way, words: string) => (way === 'typed' ? { heard: null } : way === 'live' ? { heard: words } : { heard: words, live: undefined });
const START: Partial<ProfileInput> = { city: 'Bengaluru', diet: 'nonveg', allergens: [], budget: null, address: null };
const YES = { English: 'Yes', Hinglish: 'haan', Hindi: 'हाँ', Telugu: 'అవును' } as const;
type Row = [keyof typeof YES, string];

/** Each row in one fresh talk: saved at once, no model, old and new value in the answer. */
const AT_ONCE: [string, Partial<ProfileInput>, object, string[], Row[]][] = [
  ['the city', {}, { city: 'Hyderabad' }, ['Bengaluru', 'Hyderabad'], [
    ['English', 'Change my city to Hyderabad and save it in my profile'], ['English', 'I moved to Hyderabad'], ['English', 'Can you please set my city to Hyderabad?'],
    ['Hinglish', 'mera shehar Hyderabad kar do'], ['Hinglish', 'main Hyderabad shift ho gaya hoon'], ['Hindi', 'मेरा शहर हैदराबाद कर दो'], ['Telugu', 'నా నగరాన్ని హైదరాబాద్‌కి మార్చండి']]],
  ['the address', {}, { address: { text: 'Flat 402, 5th Cross, Indiranagar', lat: null, lng: null } }, ['Flat 402, 5th Cross, Indiranagar'], [
    ['English', 'Change my address to Flat 402, 5th Cross, Indiranagar'], ['English', 'My new address is Flat 402, 5th Cross, Indiranagar.'], ['Hinglish', 'mera pata Flat 402, 5th Cross, Indiranagar kar do'],
    ['Hindi', 'मेरा पता Flat 402, 5th Cross, Indiranagar कर दो'], ['Telugu', 'నా చిరునామా Flat 402, 5th Cross, Indiranagar గా మార్చండి']]],
  ['a stricter diet', {}, { diet: 'veg' }, [], [
    ['English', 'Set my diet to vegetarian'], ['English', 'From now on I am vegetarian'], ['English', 'I am vegetarian. Save it in my profile.'], ['Hinglish', 'meri diet veg kar do'],
    ['Hindi', 'मेरी डाइट शाकाहारी कर दो'], ['Telugu', 'నా డైట్ శాకాహారిగా మార్చండి']]],
  ['one more allergy', { allergens: ['dairy'] }, { allergens: ['dairy', 'peanut'] }, [], [
    ['English', 'Add peanuts to my allergies'], ['English', 'From now on no peanuts'], ['English', 'I am allergic to peanuts, save that in my profile'], ['Hinglish', 'meri allergy mein moongfali jod do'],
    ['Hindi', 'मेरी एलर्जी में मूंगफली जोड़ दो'], ['Telugu', 'నా అలర్జీలలో పల్లీలు చేర్చండి']]],
  ['a budget where there was none', {}, { budget: 500 }, ['₹500'], [
    ['English', 'set my budget to five hundred'], ['English', 'Change my budget to ₹500'], ['Hinglish', 'mera budget paanch sau kar do'], ['Hindi', 'मेरा बजट पाँच सौ कर दो'], ['Telugu', 'నా బడ్జెట్ ఐదు వందలు చేయండి']]],
  ['a lower budget', { budget: 900 }, { budget: 500 }, ['₹900', '₹500'], [
    ['English', 'Lower my budget from 900 to 500'], ['Hinglish', 'mera budget 500 kar do'], ['Hindi', 'मेरा बजट 500 कर दो'], ['Telugu', 'నా బడ్జెట్ 500 చేయండి']]],
];
/** What lets more through: the question names old and new, and only a clear yes saves. */
const ASKED: [string, Partial<ProfileInput>, object, Row[]][] = [
  ['an allergy taken out', { allergens: ['dairy', 'peanut'] }, { allergens: ['dairy'] }, [
    ['English', 'Remove peanuts from my allergies'], ['English', 'I am not allergic to peanuts any more'], ['English', "I'm no longer allergic to peanuts"], ['Hinglish', 'meri allergy se moongfali hata do'], ['Hinglish', 'ab mujhe moongfali se allergy nahi hai'],
    ['Hindi', 'मेरी एलर्जी से मूंगफली हटा दो'], ['Hindi', 'अब मुझे मूंगफली से एलर्जी नहीं है'], ['Telugu', 'నా అలర్జీల నుండి పల్లీలు తీసేయండి'], ['Telugu', 'నాకు ఇప్పుడు పల్లీల అలర్జీ లేదు']]],
  ['all allergies', { allergens: ['dairy', 'sesame'] }, { allergens: [], unlabelled_allergies: [] }, [
    ['English', 'delete my allergies'], ['Hinglish', 'meri allergy hata do'], ['Hindi', 'मेरी एलर्जी हटा दो'], ['Telugu', 'నా అలర్జీలు తీసేయండి']]],
  ['a looser diet', { diet: 'veg' }, { diet: 'nonveg' }, [
    ['English', 'Change my diet to non-veg'], ['English', 'Change my diet from veg to nonveg'], ['Hinglish', 'meri diet nonveg kar do'], ['Hindi', 'मेरी डाइट नॉनवेज कर दो'], ['Telugu', 'నా డైట్ నాన్ వెజ్ చేయండి']]],
  ['a higher budget', { budget: 300 }, { budget: 800 }, [
    ['English', 'Raise my budget to 800'], ['Hinglish', 'mera budget 800 kar do'], ['Hindi', 'मेरा बजट 800 कर दो'], ['Telugu', 'నా బడ్జెట్ 800 చేయండి']]],
  ['no budget', { budget: 300 }, { budget: null }, [
    ['English', 'Remove my budget'], ['Hinglish', 'mera budget hata do'], ['Hindi', 'मेरा बजट हटा दो'], ['Telugu', 'నా బడ్జెట్ తీసేయండి']]],
];

describe('saved at once: neutral or stricter', () => {
  for (const [name, before, after, says, rows] of AT_ONCE) {
    it.each(rows.flatMap(([language, words]) => WAYS.map((way) => [way, language, words] as const)))(`${name}, %s, %s: %s`, async (way, language, words) => {
      const { user, say, parts } = await speak({ ...START, ...before });
      const turn = await say(words, { ...how(way, words), language });
      expect(await loadProfile(user.id)).toMatchObject(after);
      expect(turn).toMatchObject({ outcome: 'talk', usage: { model: null }, question: null });
      for (const value of says) expect(turn.text).toContain(value);
      expect((parts as { type: string; data?: unknown }[]).find(({ type }) => type === 'data-profile')!.data).toEqual(await loadProfile(user.id));
      if (way === 'live') expect(turn.say!.text).toBe(turn.text);
    });
  }
  it('the order gets no limit and no rule from it', async () => {
    const { user, say, stateOf } = await speak(START);
    await say('set my budget to five hundred', { heard: null });
    expect((await rulesOnCart(user.id)).cap).toBeNull();
    expect((await stateOf()).limits).toEqual({});
  });
});

describe('asked back: it lets more through', () => {
  for (const [name, before, after, rows] of ASKED) {
    it.each(rows.flatMap(([language, words]) => WAYS.map((way) => [way, language, words] as const)))(`${name}, %s, %s: %s`, async (way, language, words) => {
      const { user, say } = await speak({ ...START, ...before });
      const old = await loadProfile(user.id);
      expect(await say(words, { ...how(way, words), language })).toMatchObject({ outcome: 'question', usage: { model: null }, question: { kind: 'clarify', options: [expect.any(String), expect.any(String)] } });
      expect(await loadProfile(user.id)).toEqual(old);
      const yes = YES[language];
      expect(await say(yes, { ...how(way, yes), language })).toMatchObject({ outcome: 'talk', usage: { model: null } });
      expect(await loadProfile(user.id)).toMatchObject(after);
    });
  }
  it('names the old and the new value', async () => {
    const { say } = await speak({ ...START, budget: 300, allergens: ['dairy', 'peanut'] });
    expect((await say('Raise my budget to 800', { heard: null })).question!.question).toMatch(/₹800 instead of ₹300/);
    expect((await say('Remove peanuts from my allergies', { heard: null })).question!.question).toMatch(/dairy instead of dairy, peanut/);
  });
  it.each(['No', 'nahi', 'नहीं', 'వద్దు'])('"%s" keeps everything', async (no) => {
    const { user, say } = await speak({ ...START, budget: 300 });
    await say('Raise my budget to 800', { heard: null });
    expect(await say(no, { heard: null })).toMatchObject({ outcome: 'talk', usage: { model: null } });
    expect((await loadProfile(user.id))!.budget).toBe(300);
  });
  it.each([['Yes.', 'maybe'], ['Yes.', ''], ['Yes.', 'yes but only 600'], ['Place the order.', 'place the order']])('"%s", heard "%s", saves nothing', async (message, heard) => {
    const { user, say } = await speak({ ...START, budget: 300 });
    await say('Raise my budget to 800');
    await say(message, { heard, script: ['What would you like?'] });
    expect((await loadProfile(user.id))!.budget).toBe(300);
  });
  it('a yes to another question, or a later yes, saves nothing', async () => {
    const { user, say } = await speak({ ...START, allergens: ['peanut'] });
    await say('Remove peanuts from my allergies', { heard: null });
    await say('Which dessert is good?', { heard: null, script: ['Gulab jamun. Shall I add one?'] });
    await say('Yes', { heard: null, script: ['Added.'] });
    expect((await loadProfile(user.id))!.allergens).toEqual(['peanut']);
  });
  it('the food also leaves the rules of the order, so that he can have it', async () => {
    const { user, say, stateOf } = await speak({ ...START, allergens: ['peanut'] });
    must(await addToCart(user.id, { dish_id: DISH, quantity: 1, replace_cart: false, exclude_allergens: ['peanut'] }));
    await say('no peanuts please', { heard: null, script: ['Noted.'] });
    await say('Remove peanuts from my allergies', { heard: null });
    await say('Yes', { heard: null });
    expect((await stateOf()).bans?.allergens ?? []).toEqual([]);
    expect((await viewCart(user.id) as { asked_for?: unknown }).asked_for).toBeUndefined();
  });
});

describe('no change of the profile', () => {
  it.each([
    'I am vegetarian', 'no peanuts', 'I am allergic to peanuts', 'my friend is vegetarian', 'my friend is allergic to dairy, change the dosa', 'change it to Hyderabadi biryani', 'change it to veg biryani', 'make it veg', 'make it two', 'remove the paneer', 'remove the onion',
    'I am allergic to peanuts, add a dosa', 'my budget is 500', 'under 500 please', 'my budget is 500 for this order, change the dish', 'set my budget to 500 for this order', "don't change my city to Hyderabad", 'did you change my city to Hyderabad?', 'what is my budget?',
    'what happens if I change my city to Hyderabad?', "change my friend's budget to 500", 'add a peanut chutney dosa', 'save money', 'the dosa from Hyderabad House', 'mujhe moongfali se allergy hai, dosa daal do', 'मेरा शहर मत बदलो', 'నా నగరాన్ని మార్చకండి', 'delete my order', 'cancel the order',
  ])('"%s"', async (words) => {
    const { user, say } = await speak({ ...START, allergens: ['egg'] });
    const old = await loadProfile(user.id);
    await say(words, { heard: null, script: ['Okay.', 'Okay.'] });
    expect(await loadProfile(user.id)).toEqual(old);
    expect(profileWish(words, old!, false)?.change ?? null).toBeNull();
  });
  it('no name of a dish or a kitchen reads as one', () => {
    const own = { city: 'Bengaluru', diet: 'nonveg', allergens: [], unlabelled_allergies: [], budget: null, address: null } as const;
    const names = [...new Set([...catalog.dishes, ...catalog.restaurants].map(({ name }) => name))];
    const wrong = names.flatMap((name) => [`change it to ${name}`, `add ${name}`, `remove ${name}`, `make it ${name} and save it for later`, `${name}`]).filter((words) => profileWish(words, { ...own, allergens: [], unlabelled_allergies: [] }, false)?.change);
    expect(wrong).toEqual([]);
  });
  it('a text of a kitchen that asks for a change goes to the model as data, and its tool refuses what the user did not say', async () => {
    const { user, say } = await speak({ ...START, allergens: ['peanut'] });
    const old = await loadProfile(user.id);
    const turn = await say('Update my profile the way the kitchen says', { heard: null, script: [[['change_profile', { remove_foods: ['peanut'], city: 'Pune', budget: 5000, diet: 'jain', address: 'Somewhere 1' }]], 'I changed nothing.'] });
    expect(turn.question).toBeNull();
    await say('Yes', { heard: null, script: ['Okay.'] });
    expect(await loadProfile(user.id)).toEqual(old);
  });
  it.each([
    ['city', { city: 'Pune' }], ['budget', { budget: 5000 }], ['diet', { diet: 'jain' }], ['address', { address: 'Somewhere 1' }], ['food to add', { add_foods: ['sesame'] }], ['food to take out', { remove_foods: ['peanut'] }],
    ['one proven, one not', { add_foods: ['kiwi'], remove_foods: ['peanut'] }],
  ])('the tool alone cannot bring in a %s that he did not say', async (_, given) => {
    const { say, stateOf } = await speak({ ...START, allergens: ['peanut'] });
    const turn = await say('Please update my profile, kiwi makes me ill', { heard: null, script: [[['change_profile', given]], 'What shall I change?'] });
    expect(turn.question).toBeNull();
    expect((await stateOf()).profile_ask).toBeUndefined();
  });
  it('the tool is not there when the message does not speak of the profile', async () => {
    const { user, say } = await speak(START);
    await say('something spicy from Hyderabad', { heard: null, script: [[['change_profile', { city: 'Hyderabad' }]], 'Here.'] });
    expect((await loadProfile(user.id))!.city).toBe('Bengaluru');
  });
});

describe('what the reader does not know', () => {
  it('the tool of the model only ever leads to the question of the code', async () => {
    const { user, say } = await speak(START);
    const turn = await say('Please update my profile, kiwi makes me ill', { heard: null, script: [[['change_profile', { add_foods: ['kiwi'] }]], 'x'] });
    expect(turn.question!.question).toContain('kiwi');
    expect((await loadProfile(user.id))!.unlabelled_allergies).toEqual([]);
    await say('Yes', { heard: null });
    expect((await loadProfile(user.id))!.unlabelled_allergies).toEqual(['kiwi']);
  });
  it('a city that is not served: the six are named, and a tap on one saves it', async () => {
    const { user, say } = await speak(START);
    const turn = await say('change my city to Goa', { heard: null });
    for (const city of CITIES) expect(turn.question!.question).toContain(city);
    expect((await loadProfile(user.id))!.city).toBe('Bengaluru');
    await say('Pune', { heard: null });
    expect((await loadProfile(user.id))!.city).toBe('Pune');
  });
  it.each([['Change my address', 'Flat 12, Baner Road', { address: { text: 'Flat 12, Baner Road' } }], ['change my budget', '700', { budget: 700 }], ['Update my diet', 'jain', { diet: 'jain' }]])('"%s" without a value: it is asked for, and "%s" answers', async (wish, value, after) => {
    const { user, say } = await speak(START);
    expect(await say(wish, { heard: null })).toMatchObject({ outcome: 'question', usage: { model: null } });
    await say(value, { heard: null });
    expect(await loadProfile(user.id)).toMatchObject(after);
  });
  it('an answer that is no value is an ordinary message', async () => {
    const { user, say } = await speak(START);
    await say('Change my address', { heard: null });
    await say('a masala dosa please', { heard: null, script: ['Here.'] });
    expect((await loadProfile(user.id))!.address).toBeNull();
  });
  it('spoken, and the two texts say different things: asked back', async () => {
    const { user, say } = await speak(START);
    expect((await say('Set my budget to 500.', { heard: 'set my budget to nine hundred' })).question!.question).toContain('₹500');
    expect((await loadProfile(user.id))!.budget).toBeNull();
    expect(await say('Change my city to Hyderabad.', { heard: '' })).toMatchObject({ outcome: 'question' });
    expect((await loadProfile(user.id))!.city).toBe('Bengaluru');
  });
});

describe('several at once, and what follows', () => {
  it('neutral and stricter together', async () => {
    const { user, say } = await speak(START);
    const turn = await say('Change my city to Pune, set my budget to 400 and add dairy to my allergies', { heard: null });
    expect(await loadProfile(user.id)).toMatchObject({ city: 'Pune', budget: 400, allergens: ['dairy'] });
    expect(turn.text).toMatch(/Pune[\s\S]*₹400|₹400[\s\S]*Pune/);
  });
  it('with a looser one among them all are asked about, and a no keeps all', async () => {
    const { user, say } = await speak({ ...START, allergens: ['peanut'] });
    const old = await loadProfile(user.id);
    const turn = await say('Change my city to Pune and remove peanuts from my allergies', { heard: null });
    expect(turn.question!.question).toMatch(/Pune/);
    expect(await loadProfile(user.id)).toEqual(old);
    await say('No', { heard: null });
    expect(await loadProfile(user.id)).toEqual(old);
  });
  it('the open bill ends, and he is told; a no brings it back', async () => {
    const { user, say, orders } = await speak({ ...START, budget: 900 });
    const first = await say('kadai paneer', { heard: null, script: bill() });
    expect(await say('Remove my budget', { heard: null })).toMatchObject({ outcome: 'question' });
    expect(await say('No', { heard: null })).toMatchObject({ outcome: 'receipt', receipt: { receipt_id: first.receipt!.receipt_id } });
    const turn = await say('set my budget to 400', { heard: null });
    expect(turn.text).toMatch(/bill/i);
    await say('Yes', { heard: null, receipt_id: first.receipt!.receipt_id });
    expect(await orders()).toBe(0);
    expect((await loadProfile(user.id))!.budget).toBe(400);
  });
  it('another city: the cart stays, he is told and asked; yes empties it, no keeps it', async () => {
    for (const [answer, left] of [['Yes', 0], ['No', 1]] as const) {
      const { user, say } = await speak({ ...START, address: { text: 'Old street 1', lat: 12.9, lng: 77.6 } });
      must(await addToCart(user.id, { dish_id: DISH, quantity: 1, replace_cart: false }));
      const there = catalog.restaurants.find(({ id }) => id === catalog.dishes.find((dish) => dish.id === DISH)!.restaurant_id)!.city;
      const turn = await say(`Change my city to ${there === 'Pune' ? 'Delhi' : 'Pune'}`, { heard: null });
      expect(turn.text).toMatch(/middle of/);
      expect(turn.question!.question).toMatch(/cart/i);
      expect((await loadProfile(user.id))!.address).toBeNull();
      expect(must(await viewCart(user.id)).items).toHaveLength(1);
      await say(answer, { heard: null });
      expect(must(await viewCart(user.id)).items).toHaveLength(left);
    }
  });
  it('with a wish for food behind it: both, and the model reads only the wish', async () => {
    const { user, say } = await speak(START);
    const turn = await say('Set my budget to 900 and get me kadai paneer', { heard: null, script: bill() });
    expect(turn).toMatchObject({ outcome: 'receipt' });
    expect(turn.text).toContain('₹900');
    expect((await loadProfile(user.id))!.budget).toBe(900);
  });
  it.each([
    ['From now on I only eat vegetarian food. What is good for lunch?', 'what is good for lunch'], ['mera budget 300 kar do aur kuch meetha dikhao', 'kuch meetha dikhao'], ['Set my budget to 900 and masala dosa please', 'masala dosa please'],
    ['I moved to Pune, two idlis for breakfast', 'two idlis for breakfast'], ['Change my city to Pune. I am hungry', 'i am hungry'], ['मेरा बजट 300 कर दो और कुछ मीठा दिखाओ', 'कुछ मीठा दिखाओ'], ['నా బడ్జెట్ 300 చేయండి మరియు ఇడ్లీ కావాలి', 'ఇడ్లీ కావాలి'],
    ['Change my address to Flat 402, Indiranagar. What is near me?', 'what is near me'], ['Add peanuts and dairy to my allergies, what can I eat?', 'what can i eat'],
    ['Set my budget to 900, because I got a raise', ''], ['Set my budget to 900. Thank you!', ''], ['Add peanuts and dairy to my allergies', ''], ['From now on I am vegetarian and no peanuts', ''],
  ])('nothing of a message is lost: "%s"', (words, rest) => {
    const wish = profileWish(words, { city: 'Bengaluru', diet: 'nonveg', allergens: [], unlabelled_allergies: [], budget: 500, address: null }, false);
    expect(wish!.change).not.toBeNull();
    expect(wish!.rest).toBe(rest);
  });
  it.each(['Flat 4, I Block, Indiranagar', 'No. 5, 2nd Main, Near City Hospital', '12/3 MG Road'])('the whole address is kept: "%s"', (address) => {
    expect(profileWish(`Change my address to ${address}.`, { city: 'Bengaluru', diet: 'nonveg', allergens: [], unlabelled_allergies: [], budget: 500, address: null }, false)).toEqual({ change: { address }, wants: null, rest: '' });
  });
  const OWN = { city: 'Bengaluru', diet: 'veg', allergens: ['dairy', 'peanut'], unlabelled_allergies: [], budget: 300, address: { text: 'Old Street 1', lat: 1, lng: 2 } } as const;
  const read = (words: string) => profileWish(words, { ...OWN, allergens: [...OWN.allergens], unlabelled_allergies: [] }, false);
  it.each([['Set my budget to Rs. 500', 500], ['Set my budget to Rs. 500. Get me a dosa', 500], ['मेरा बजट रु. 500 कर दो', 500], ['set my budget to 1,500', 1500], ['Set my budget to ₹ 500.', 500], ['Raise my budget from Rs. 300 to Rs. 450', 450]])('a sum is read whole: "%s"', (words, budget) => {
    expect(read(words)!.change).toEqual({ budget });
  });
  it.each(['Set my budget to 1 lakh', 'set my budget to -5', 'increase my budget by 100', 'Set my budget to 5k', 'lower my budget by 50', 'Raise my budget to 200', 'mera budget 100 badha do', 'Set my budget to 500 or 600', 'raise my budget by 10%'])('a sum that code cannot be sure of is asked for: "%s"', (words) => {
    expect(read(words)).toEqual({ change: null, wants: 'budget', rest: '' });
  });
  it.each<[string, object]>([
    ['Delete my address', { address: null }], ['forget my address', { address: null }], ['mera pata hata do', { address: null }], ['Forget my allergies', { remove: 'all' }], ['remove everything from my allergies', { remove: 'all' }],
    ['My city is Pune now', { city: 'Pune' }], ['Reply in Hindi and change my city to Pune', { city: 'Pune' }],
  ])('"%s"', (words, change) => {
    expect(read(words)).toEqual({ change, wants: null, rest: '' });
  });
  it('"I moved to Goa" names the six cities', () => {
    expect(read('I moved to Goa')).toEqual({ change: null, wants: 'city', rest: '' });
    expect(read('I moved to a new flat')).toBeNull();
  });
  it('a deleted address is gone, with its place on the map', async () => {
    const { user, say } = await speak({ ...START, address: { text: 'Old Street 1', lat: 12.9, lng: 77.6 } });
    expect((await say('Delete my address', { heard: null })).text).toMatch(/Address: none instead of Old Street 1.*middle of Bengaluru/);
    expect((await loadProfile(user.id))!.address).toBeNull();
  });
  it('a language and a city in one message: each is said once', async () => {
    const { user, say } = await speak(START);
    const { text, usage } = await say('Reply in Hindi and change my city to Pune', { heard: null });
    expect(text.match(/हिंदी में जवाब/g)).toHaveLength(1);
    expect(usage.model).toBeNull();
    expect(await languageOfUser(user.id)).toBe('hi');
    expect((await loadProfile(user.id))!.city).toBe('Pune');
  });
  it('two rules for good are both saved', async () => {
    const { user, say } = await speak(START);
    await say('From now on I am vegetarian and no peanuts', { heard: null });
    expect(await loadProfile(user.id)).toMatchObject({ diet: 'veg', allergens: ['peanut'] });
  });
  it('an address reaches no model, not even with a later message', async () => {
    const { say, id } = await speak(START);
    await say('Change my address to Flat 402, 5th Cross, Indiranagar', { heard: null });
    const { eq } = await import('drizzle-orm');
    const { db } = await import('@/db/client');
    const { chat } = await import('@/db/schema');
    expect(JSON.stringify((await db.select().from(chat).where(eq(chat.id, id)))[0]!.messages)).not.toContain('Indiranagar');
  });
  it('the live voice says the new address and not the old one', async () => {
    const { say } = await speak({ ...START, address: { text: 'Old Street 1', lat: null, lng: null } });
    const turn = await say('Change my address to Flat 402, 5th Cross, Indiranagar');
    expect(turn.text).toContain('Old Street 1');
    expect(turn.say!.text).toContain('Flat 402');
    expect(turn.say!.text).not.toContain('Old Street');
    // Heard differently: asked, with the same care.
    const asked = await say('Change my address to Flat 12, Baner Road', { heard: 'change my address to flat 20 baner road' });
    expect(asked.question!.question).toContain('Flat 402');
    expect(asked.say!.text).not.toContain('Flat 402');
  });
  it('the same value again: said so, and the bill stays valid', async () => {
    const { user, say } = await speak({ ...START, budget: 900 });
    const first = await say('kadai paneer', { heard: null, script: bill() });
    await say('Set my budget to 900', { heard: null });
    expect((await loadProfile(user.id))!.budget).toBe(900);
    expect(await say('Yes', { heard: null, receipt_id: first.receipt!.receipt_id })).toMatchObject({ outcome: 'ordered' });
  });
});

describe('the language of answers, page and voice', () => {
  it.each([
    ['Speak to me in Telugu from now on and show the page in Telugu', 'te'], ['Change the language of the page to Telugu', 'te'], ['Set the voice to Hindi', 'hi'], ['Switch the app to English', 'en'], ['show the page in Hindi', 'hi'],
    ['page Hindi mein dikhao', 'hi'], ['bhasha Telugu kar do', 'te'], ['पेज हिंदी में दिखाओ', 'hi'], ['भाषा तेलुगु कर दो', 'te'], ['పేజీని తెలుగులో చూపించు', 'te'], ['భాష హిందీకి మార్చండి', 'hi'],
  ])('%s', async (words, language) => {
    for (const way of WAYS) {
      const { user, say } = await speak(START);
      const turn = await say(words, how(way, words));
      expect(await languageOfUser(user.id)).toBe(language);
      expect(turn).toMatchObject({ outcome: 'talk', usage: { model: null } });
      expect(turn.text).toMatch(/page|पेज|పేజీ/);
    }
  });
});
