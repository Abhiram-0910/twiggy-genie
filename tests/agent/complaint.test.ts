import { describe, expect, it } from 'vitest';
import type { PromisedOrder } from '@/contract';
import { chosenOption, disagrees, feelsIll, placeReport, portionsSaid, readComplaint, reportable, type Rules } from '@/agent/complaint';

describe('what a message reports about food that came', () => {
  it.each([
    ['The raita was missing', { kind: 'missing' }], ["I didn't get the raita", { kind: 'missing' }], ['one dosa never came', { kind: 'missing' }], ['raita nahi aaya', { kind: 'missing' }], ['mujhe raita nahi mila', { kind: 'missing' }], ['रायता नहीं आया', { kind: 'missing' }], ['రైతా రాలేదు', { kind: 'missing' }], ['raita raledu', { kind: 'missing' }], ['there was no raita in the bag', { kind: 'missing' }],
    ["my whole order didn't come", { kind: 'other', whole: true }],
    ['I got the wrong dish', { kind: 'wrong_dish' }], ['they sent paneer instead of dal', { kind: 'wrong_dish' }], ['galat dish aayi', { kind: 'wrong_dish' }], ['गलत डिश आई', { kind: 'wrong_dish' }], ['వేరే వంటకం వచ్చింది', { kind: 'wrong_dish' }],
    ['the food came late', { kind: 'late' }], ['khana der se aaya', { kind: 'late' }], ['खाना देर से आया', { kind: 'late' }], ['ఆలస్యంగా వచ్చింది', { kind: 'late' }],
    ['the dosa was cold', { kind: 'other' }], ['it came spilled', { kind: 'other' }], ['khana thanda tha', { kind: 'other' }], ['खाना ठंडा था', { kind: 'other' }], ['దోశ చల్లగా వచ్చింది', { kind: 'other' }],
    ['there was onion in it', { kind: 'inside', foods: ['onion'] }], ['there were peanuts in my dosa', { kind: 'inside', foods: ['peanut'] }], ['usme pyaaz tha', { kind: 'inside', foods: ['onion'] }], ['उसमें प्याज था', { kind: 'inside', foods: ['onion'] }], ['అందులో ఉల్లిపాయ ఉంది', { kind: 'inside', foods: ['onion'] }], ['there was chicken in my veg curry', { kind: 'inside' }], ['it was too spicy', { kind: 'inside', foods: ['spicy'] }],
    ['they ignored my request', { kind: 'ignored' }], ['why was the raita missing?', { kind: 'missing' }],
    ['I found onion in my dosa', { kind: 'inside', foods: ['onion'] }], ['there was extra ghee in the dosa', { kind: 'inside' }], ['the raita was not included', { kind: 'missing' }], ['raita not received', { kind: 'missing' }],
  ])('"%s"', (message, wanted) => expect(readComplaint(message)).toMatchObject(wanted));

  it.each([
    'order something spicy under 300, no peanuts', 'cold coffee please', 'a cold drink', 'no onion', 'is the raita missing?', 'was it cold?', 'I ordered the wrong dish, remove it', 'I want a different dish', 'make it two', 'cancel my order', 'yes', 'where is my order', 'something with paneer', 'get me dosa instead', 'I did not get that',
    'kuch thanda chahiye', 'pyaaz mat dalna', 'प्याज मत डालना', 'ఉల్లిపాయ వద్దు', 'less oil please', 'the usual', 'which dish has peanuts', 'does it have onion', 'extra spicy', 'I have a peanut allergy', 'no onion in my dosa', 'less oil in my dosa', 'extra ghee in the dosa', 'onion in my dosa please', 'please do not send cutlery', 'do not get me anything with egg', 'never send me cutlery', 'anything but chicken', 'chicken biryani',
  ])('"%s" reports nothing', (message) => expect(readComplaint(message)).toBeNull());

  it.each(['I feel sick after eating it', "I'm having an allergic reaction", 'my throat is swelling', 'I vomited', "I can't breathe", 'ulti ho rahi hai', 'tabiyat kharab ho gayi', 'उल्टी हो रही है', 'खाने के बाद तबीयत खराब हो गई', 'వాంతులు అవుతున్నాయి', 'ఊపిరి ఆడటం లేదు'])('"%s" is about health', (message) => expect(feelsIll(message)).toBe(true));
  it.each(['వెన్న నోట్లో పడితే నాకు ఊపిరి ఆడదు.', 'జీడిపప్పు తింటే ఊపిరి ఆడదు.', "if I eat cashews I can't breathe", "whenever I have milk I can't breathe", "I can't breathe when I eat nuts", 'moongfali khane se saans nahi aati', 'मूंगफली खाने से सांस नहीं आती', 'दूध पीता हूँ तो सांस नहीं आती', 'no onion, it gives me a rash', 'I am allergic to peanuts', 'paneer makes me ill', 'I am sick of dosa', 'pyaaz se allergy hai', 'something light'])('"%s" is a wish, not an emergency', (message) => expect(feelsIll(message)).toBe(false));
});

const order = (id: string, dishes: [string, number][], over: object = {}) => ({
  order_id: id, status: 'DELIVERED', placed_at: '2026-12-27T07:46:00.000Z', status_history: [{ status: 'PLACED', reached_at: '2026-12-27T07:46:00.000Z' }, { status: 'DELIVERED', reached_at: '2026-12-27T07:50:00.000Z' }],
  items: dishes.map(([name, quantity], index) => ({ dish_id: `${id}${index}`, name, quantity })), ...over,
}) as unknown as PromisedOrder;
const none: Rules = { diet: 'nonveg', allergens: [], unlabelled_allergies: [] };
const place = (message: string, orders: PromisedOrder[], rules = none) => placeReport(readComplaint(message)!, message, orders, rules, feelsIll(message));

describe('which order and which dish', () => {
  const meal = order('A', [['Paneer Thali (Large)', 2], ['Boondi Raita', 1]]);
  const snack = order('B', [['Pani Puri', 1]]);
  it('finds the dish by its name, in the order that has it', () => {
    expect(place('The raita was missing', [snack, meal])).toMatchObject({ ready: { kind: 'missing', order_id: 'A', dish: 'Boondi Raita', quantity: 1 } });
    expect(place('one thali was missing', [meal])).toMatchObject({ ready: { dish: 'Paneer Thali (Large)', quantity: 1, of: 2 } });
    expect(place('both thalis, the thali was missing', [meal])).toMatchObject({ ready: { quantity: 2 } });
  });
  it('takes the only dish there is, and asks when there are more', () => {
    expect(place('something was missing', [snack])).toMatchObject({ ready: { order_id: 'B', dish: 'Pani Puri' } });
    expect(place('something was missing', [meal])).toMatchObject({ ask: 'dish', options: [{ dish: 'Paneer Thali (Large)' }, { dish: 'Boondi Raita' }] });
    expect(place('రైతా రాలేదు', [snack, meal])).toMatchObject({ ask: 'dish', options: { length: 3 } });
    expect(place('the food came late', [snack, meal])).toMatchObject({ ask: 'order', options: { length: 2 } });
  });
  it('knows a broken rule from a request and from a matter of taste', () => {
    const asked = order('C', [['Upma', 1]], { kitchen_requests: [{ id: 'r1', kind: 'leave_out', text: 'No onion', dish: 'Upma', dish_id: 'C0', answer: 'can_do' }] });
    expect(place('there was onion in it', [asked])).toMatchObject({ ready: { kind: 'request_not_followed', request_id: 'r1', dish: 'Upma' } });
    expect(place('there was onion in it', [asked], { ...none, diet: 'jain' })).toMatchObject({ ready: { kind: 'against_my_rules' } });
    expect(place('there were peanuts in it', [asked], { ...none, allergens: ['peanut'] })).toMatchObject({ ready: { kind: 'against_my_rules', order_id: 'C' } });
    expect(place('there were peanuts in it', [asked])).toMatchObject({ ready: { kind: 'other' } });
    expect(place('there was chicken in it', [asked], { ...none, diet: 'veg' })).toMatchObject({ ready: { kind: 'against_my_rules' } });
    expect(place('they ignored my request', [asked])).toMatchObject({ ready: { kind: 'request_not_followed', request_id: 'r1' } });
    expect(place('they ignored my request', [snack])).toMatchObject({ ready: { kind: 'other' } });
  });
  it('takes only what was delivered in the last 24 hours', () => {
    const now = new Date('2026-12-28T07:49:00.000Z');
    expect(reportable([meal, order('D', [['Upma', 1]], { status: 'PREPARING' })], now)).toEqual([meal]);
    expect(reportable([meal], new Date('2026-12-28T07:51:00.000Z'))).toEqual([]);
  });
  it('reads the button, the name on it, and how many', () => {
    const options = [{ label: 'Paneer Thali (Large)', order_id: 'A', dish: 'Paneer Thali (Large)' }, { label: 'Boondi Raita', order_id: 'A', dish: 'Boondi Raita' }];
    expect(chosenOption('Boondi Raita', options)).toBe(options[1]);
    expect(chosenOption('the raita', options)).toBe(options[1]);
    expect(chosenOption('hm', options)).toBeUndefined();
    expect(['one of them', '2', 'both', 'dono', '9'].map((text) => portionsSaid(text, 2))).toEqual([1, 2, 2, 2, 1]);
  });
  it('a dish that is named wins over "my order", and the whole order stays whole', () => {
    expect(place('My order was missing the raita', [meal])).toMatchObject({ ready: { kind: 'missing', dish: 'Boondi Raita' } });
    expect(place('mera order aaya, raita nahi aaya', [meal])).toMatchObject({ ready: { kind: 'missing', dish: 'Boondi Raita' } });
    expect(place('my order was missing the pickle', [meal])).toMatchObject({ ask: 'dish' });
    expect(place("my whole order didn't come, thali and raita", [meal])).toMatchObject({ ready: { kind: 'other', order_id: 'A' } });
  });
  it.each([['I ordered 3 dosas and 1 was missing', 1], ['1 of 3 dosas was missing', 1], ['I got 1 dosa and 2 were missing', 2], ['2 dosas were missing, I ordered 3', 2], ['the 3 dosas I ordered were missing', 3], ['I ordered 3 dosas, they were missing', 3]])('"%s": %i missing', (message, number) => expect(portionsSaid(message, 3)).toBe(number));
  it('a report about one dish never lands on the request of another', () => {
    const asked = order('C', [['Upma', 1]], { kitchen_requests: [{ id: 'r1', kind: 'leave_out', text: 'No onion', dish: 'Upma', dish_id: 'C0', answer: 'can_do' }] });
    expect(place('There was onion in the raita', [asked, meal])).toMatchObject({ ready: { kind: 'other', order_id: 'A', dish: 'Boondi Raita' } });
    // The food itself names no dish.
    expect(place('there was onion in it', [asked, order('E', [['Onion Rava Dosa', 1]])])).toMatchObject({ ready: { kind: 'request_not_followed', dish: 'Upma' } });
  });
  it.each(['veg', 'jain', 'eggetarian'] as const)('fish and prawns break the diet %s', (diet) => {
    for (const food of ['fish', 'prawns', 'chicken']) expect(place(`there was ${food} in my thali`, [meal], { ...none, diet }), food).toMatchObject({ ready: { kind: 'against_my_rules' } });
    expect(place('there was fish in my thali', [meal])).toMatchObject({ ready: { kind: 'other' } });
  });
  it.each(['I disagree', "I don't agree", 'main sahmat nahi hoon', 'मुझे मंज़ूर नहीं', 'నేను ఒప్పుకోను'])('"%s" is a no to the decision', (message) => expect(disagrees(message)).toBe(true));
});
