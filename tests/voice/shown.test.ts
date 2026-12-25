import { describe, expect, it } from 'vitest';
import { readBans } from '@/agent/bans';
import { shownLine } from '@/voice/shown';

const OWNER = 'okay now i am in mood to buy a very good dosa i mean uh no no i want biriyani';
describe('the line on the page', () => {
  it.each([
    ['English', 'I’m in the mood for biryani.', 'I’m in the mood for biryani.', OWNER],
    ['Hinglish', 'I want biryani.', 'Mujhe biryani chahiye.', 'accha mujhe ek dosa chahiye nahi nahi dosa nahi biryani chahiye'],
    ['Hindi', 'I want biryani.', 'मुझे बिरयानी चाहिए।', 'मुझे एक डोसा चाहिए नहीं नहीं बिरयानी चाहिए'],
    ['Telugu', 'I want biryani.', 'నాకు బిర్యానీ కావాలి.', 'నాకు ఒక దోస కావాలి కాదు కాదు బిర్యానీ కావాలి'],
  ])('%s: the owner’s sentence, in the words that were spoken', (_, understood, shown, heard) => expect(shownLine({ understood, shown, heard })).toBe(shown));

  it.each([
    ['English', 'No peanuts, under 300.', 'No peanuts, under 300.'], ['Hinglish', 'No peanuts, under 300.', 'Moongfali nahi, 300 se kam.'],
    ['Hindi', 'No peanuts, under 300.', 'मूंगफली नहीं, 300 से कम।'], ['Telugu', 'No peanuts, under 300.', 'పల్లీలు వద్దు, 300 లోపు.'],
  ])('%s: no peanuts. The same food and number stand on the page and with the server', (_, understood, shown) => {
    expect(shownLine({ understood, shown, heard: 'x' })).toBe(shown);
    expect(readBans(shown).exclude_allergens).toEqual(readBans(understood).exclude_allergens);
  });

  it.each([['Make it two.', '2 कर दो।'], ['Make it two.', 'రెండు చేయండి.'], ['Two dosas.', '2 dosa'], ['One dosa.', 'నాకు ఒక దోస కావాలి.'], ['Under three hundred.', '₹300 से कम।']])('%s and %s say the same', (understood, shown) => expect(shownLine({ understood, shown, heard: 'x' })).toBe(shown));
  it.each([['Make it two.', '3 కావాలి.'], ['I want biryani.', 'मुझे डोसा चाहिए।'], ['I want biryani.', 'నాకు దోస, బిర్యానీ కావాలి.'], ['No peanuts.', 'పాలు వద్దు.']])('%s and %s do not', (understood, shown) => expect(shownLine({ understood, shown, heard: 'x' })).toBe('x'));

  it('a line with another food or number, or none, gives way to what was heard, and never leaves a gap', () => {
    const heard = 'पल्ली नहीं तीन सौ से कम';
    for (const shown of ['', '  ', undefined, 'दूध नहीं, 300 से कम।', 'मूंगफली नहीं, 500 से कम।']) expect(shownLine({ understood: 'No peanuts, under 300.', shown, heard })).toBe(heard);
    expect(shownLine({ understood: 'Yes.', shown: '', heard: '' })).toBe('Yes.');
  });
});
