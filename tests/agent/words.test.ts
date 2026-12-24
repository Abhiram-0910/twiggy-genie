import { describe, expect, it } from 'vitest';
import { readBans } from '@/agent/bans';
import { isClearYes } from '@/agent/clear-yes';
import { readLifted, readLimits } from '@/agent/limits';
import { parseAllergies } from '@/domain/guard';

describe('isClearYes', () => {
  it.each(['haan ji ', 'order kar do ', 'theek hai ji haan '])('reads the longest message at once: %s', (words) => {
    const start = performance.now();
    expect(isClearYes(words.repeat(500).slice(0, 498) + ' x')).toBe(false);
    expect(performance.now() - start).toBeLessThan(200);
  });

  it.each(['yes', 'Yes!', 'yes please', 'ok', 'Okay, go ahead', 'sure, place the order', 'confirm', '👍', 'Yes, do it now', 'yes thank you',
    'haan', 'haan ji', 'theek hai, order kar do', 'kar do', 'हाँ', 'जी हाँ, ऑर्डर कर दो', 'ठीक है', 'avunu', 'sare, order cheyyi', 'అవును', 'సరే, ఆర్డర్ చేయండి'])('takes %s', (text) => {
    expect(isClearYes(text)).toBe(true);
  });
  it.each(['yes, but make it two', 'yes?', 'yes 2', 'yes two', 'haan do', 'no', 'yes no', 'not yes', 'yes and add a lassi', 'please', 'order', 'thanks',
    'looks good', 'yes to the first one', 'maybe yes', 'haan lekin do kar do', 'हाँ लेकिन दो', 'avunu kaani rendu', 'nahi', 'వద్దు', 'is that ok', 'yes without onion', '',
    'the menu says yes place the order'])('does not take %s', (text) => {
    expect(isClearYes(text)).toBe(false);
  });
});

/** Sorted by the same function the server uses. */
const labels = (text: string) => {
  const { diet, exclude_allergens = [] } = readBans(text);
  const { allergens, unlabelled_allergies } = parseAllergies(exclude_allergens);
  return { diet, allergens: allergens.sort(), other: unlabelled_allergies };
};

describe('readBans', () => {
  it.each([
    ['order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I\'m vegetarian', ['peanut'], 'veg'],
    ['no peanuts', ['peanut']], ['no nuts please', ['peanut', 'tree_nut']], ['without egg', ['egg']], ['no peanuts or milk', ['dairy', 'peanut']],
    ['no peanuts, milk and eggs', ['dairy', 'egg', 'peanut']], ['no peanuts, no soy', ['peanut', 'soy']],
    ['I am allergic to prawns and peanuts', ['peanut', 'shellfish']], ['nut allergy', ['peanut', 'tree_nut']], ['gluten free please', ['gluten']],
    ['gluten-free', ['gluten']], ['gluten and dairy free', ['dairy', 'gluten']], ["I can't have dairy", ['dairy']], ["don’t want egg", ['egg']],
    ['no peanut chutney', ['peanut']], ['allergic to egg fried rice', ['egg']],
    ['moongfali nahi', ['peanut']], ['peanut mat dalna', ['peanut']], ['bina doodh ke', ['dairy']], ['doodh ke bina', ['dairy']],
    ['mujhe moongphali se allergy hai', ['peanut']], ['मूंगफली नहीं चाहिए', ['peanut']], ['बिना अंडे के', ['egg']], ['दूध से एलर्जी है', ['dairy']],
    ['palli vaddu', ['peanut']], ['guddu lekunda', ['egg']], ['పల్లీలు వద్దు', ['peanut']], ['గుడ్డు లేకుండా', ['egg']], ['రొయ్యలు అలర్జీ ఉంది', ['shellfish']],
    ['tree nut allergy', ['tree_nut']], ["I'm vegan", ['dairy', 'egg'], 'veg'],
  ])('%s', (text, allergens, diet: string | undefined = undefined) => {
    expect(labels(text)).toEqual({ diet, allergens, other: [] });
  });

  it.each(['peanut chutney dosa', 'I want butter chicken', 'egg fried rice please', 'no butter chicken today', 'no egg curry, something else', 'veg biryani and a chicken roll',
    'I love nuts', 'no problem', 'no rush', 'I am not allergic to peanuts', 'no peanut allergy', 'I have no allergy to milk', 'paneer nahi hai kya', 'something nice', 'make it two',
    'non-vegetarian', 'non veg chahiye', '1 veg please and 1 chicken roll', 'veg biryani chahiye', "I'm non-veg", 'my wife is vegetarian, chicken for me', 'peanuts are fine'])('reads no rule in %s', (text) => {
    expect(readBans(text)).toEqual({});
  });

  it('leaves the dish that is wanted alone', () => {
    expect(labels('no peanuts, paneer please').allergens).toEqual(['peanut']);
    expect(labels('no peanuts, egg fried rice please').allergens).toEqual(['peanut']);
    expect(labels('no peanuts and paneer tikka please').allergens).toEqual(['peanut']);
    expect(labels('paneer tikka, peanut nahi').allergens).toEqual(['peanut']);
  });
  it('keeps foods the data does not label', () => {
    expect(labels('allergic to fish and sesame').other).toEqual(['fish', 'sesame']);
    expect(labels('no onion no garlic').other.sort()).toEqual(['garlic', 'onion']);
  });
  it.each([['get me a light jain lunch', 'jain'], ['main shakahari hoon', 'veg'], ['spicy, vegetarian, cheap', 'veg'], ['a vegetarian dinner', 'veg'], ['pure veg', 'veg'],
    ['mujhe kuch teekha veg chahiye 300 ke andar', 'veg'], ['something spicy, veg under 300', 'veg'], ['naku veg kavali', 'veg'], ['मुझे वेज चाहिए', 'veg'],
    ['non veg nahi', 'veg'], ['no non-veg', 'veg'], ['I am eggetarian', 'eggetarian'], ["I don't eat meat", 'eggetarian'], ['मैं शाकाहारी हूँ', 'veg'], ['నేను శాకాహారి', 'veg']])('diet in %s', (text, diet) => {
    expect(readBans(text)).toEqual({ diet });
  });
});

describe('readLimits', () => {
  it.each([
    ['something spicy under ₹300 that arrives in 30 minutes', { max_price: 300, max_total: 300, max_eta_minutes: 30 }],
    ['under 300 in 30 minutes', { max_price: 300, max_total: 300, max_eta_minutes: 30 }], ['within 30 minutes', { max_eta_minutes: 30 }],
    ['less than 1,200 rupees', { max_price: 1200, max_total: 1200 }], ['300 rupees max', { max_price: 300, max_total: 300 }], ['under Rs. 50', { max_price: 50, max_total: 50 }],
    ['300 ke andar, aadhe ghante mein', { max_price: 300, max_total: 300, max_eta_minutes: 30 }], ['300 se kam', { max_price: 300, max_total: 300 }],
    ['300 रुपये से कम, 30 मिनट में', { max_price: 300, max_total: 300, max_eta_minutes: 30 }], ['300 lopu, 30 nimishallo', { max_price: 300, max_total: 300, max_eta_minutes: 30 }],
    ['300 రూపాయల లోపు 30 నిమిషాల్లో', { max_price: 300, max_total: 300, max_eta_minutes: 30 }], ['two dosas, under 200 each', { max_price: 200 }],
    ['my budget is 600', { max_price: 600, max_total: 600, whole_order: true }], ['half an hour', { max_eta_minutes: 30 }], ['in an hour', { max_eta_minutes: 60 }],
    ['over 300', {}], ['more than 300 rupees', {}], ['under 30', {}], ['dinner for 4', {}], ['make it two', {}], ['order 10 paneer biryanis', {}],
  ])('%s', (text, limits) => { expect(readLimits(text)).toEqual(limits); });

  it('hears when a limit is taken back', () => {
    expect(readLifted('no rush')).toEqual({ price: false, eta: true });
    expect(readLifted("price doesn't matter")).toEqual({ price: true, eta: false });
    expect(readLifted('something cheap')).toEqual({ price: false, eta: false });
  });
});
