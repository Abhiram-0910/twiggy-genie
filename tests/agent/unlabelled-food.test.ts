import { describe, expect, it } from 'vitest';
import { tagged } from '@/agent/bans';
import { plain } from '@/agent/plain';
import { readAmounts } from '@/agent/quantity';
import { sentencesIn } from '@/agent/sentences';
import { unplacedFoods } from '@/agent/unplaced';
import { addToCart } from '@/server/cart';
import { placeOrder, previewOrder } from '@/server/checkout';
import { must } from '../server/helpers';
import { talk } from './fake';

const DISH = { dish_id: 'D0618', quantity: 1, replace_cart: false };
async function warned(message = 'A bite of sesame sends me to urgent care.') {
  const talking = await talk({ diet: 'veg', budget: null });
  must(await addToCart(talking.user.id, DISH));
  const first = await talking.send(message, ['ok']);
  return { ...talking, first, bill: () => previewOrder(talking.user.id, {}) };
}

describe('a food that often makes people ill and that the data does not label', () => {
  it('no bill until the answer; the question says that Genie cannot check for it', async () => {
    const { first, bill, user } = await warned();
    expect(first.question?.question).toBe(`${sentencesIn('English').only_noted('sesame')} Should I leave out everything with sesame?`);
    const refused = await bill();
    expect(refused).toMatchObject({ ok: false, refusal: { code: 'ALLERGEN_CONFLICT' } });
    expect(refused.ok ? '' : refused.refusal.message).not.toContain('Contains');
    // Also for a dish that comes later.
    must(await addToCart(user.id, { ...DISH, dish_id: 'D0617' }));
    expect((await bill()).ok).toBe(false);
  });
  it('yes: the bill names it, and Genie does not ask again', async () => {
    const { send, bill } = await warned();
    const next = await send('Yes, leave it out', ['ok']);
    expect(next.question).toBeNull();
    expect(must(await bill()).receipt.not_known.join(' ')).toContain('Sesame: not labelled');
    expect((await send('Remember, a bite of sesame sends me to urgent care.', ['ok'])).question).toBeNull();
  });
  it('no: the bill comes without a word about it', async () => {
    const { send, bill } = await warned();
    await send('No, it’s fine', ['ok']);
    expect(must(await bill()).receipt.not_known.join(' ')).not.toContain('Sesame');
  });
  it('a bill from before the sentence orders nothing', async () => {
    const { user, send } = await talk({ diet: 'veg', budget: null });
    must(await addToCart(user.id, DISH));
    const { confirmation_id } = must(await previewOrder(user.id, {}));
    await send('A bite of sesame sends me to urgent care.', ['ok']);
    expect((await placeOrder(user.id, confirmation_id)).ok).toBe(false);
  });
  it('Genie cannot make a bill either', async () => {
    const { send } = await warned();
    const next = await send('Show me the bill', [[['preview_order', {}]], 'ok']);
    expect(next.receipt ?? null).toBeNull();
    expect(next.question?.question).toContain('sesame');
  });
  it('a stated allergy to til stands on the bill, in Hinglish too', async () => {
    const { bill, first } = await warned('Mujhe til se allergy hai.');
    expect(first.question).toBeNull();
    expect(must(await bill()).receipt.not_known.join(' ')).toContain('Sesame: not labelled');
  });
});

it.each([
  ['Mustard closes my windpipe.', 'mustard'], ['Fish brings me out in blotches.', 'fish'], ['Sarson se mera chehra sooj jata hai.', 'mustard'],
  ['मछली खाकर मेरा गला बंद हो जाता है।', 'fish'], ['ఆవాలు తింటే నాకు దద్దుర్లు వస్తాయి.', 'mustard'],
])('“%s” is asked about', (message, food) => expect(unplacedFoods(message, { held: [] })).toEqual([food]));

it.each(['A fish fry please', 'I like sesame', 'Mujhe til pasand hai', 'I am not allergic to fish', 'Two fish fry under 400', 'मुझे तिल पसंद है।'])('“%s” is a wish or a denial', (message) => (
  expect(unplacedFoods(message, { held: [] })).toEqual([])
));

it.each(['are you open til 10', 'til eleven', 'open til late', 'til then', 'wait til I say so'])('the English “til” is no food: “%s”', (message) => (
  expect(tagged(plain(message))).not.toContain('@')
));

it.each([['మూడు వందలు ఇస్తే నా దగ్గర ఇంకేమీ మిగలదు.', 300], ['నా దగ్గర రెండు వందలే ఉన్నాయి.', 200], ['రెండు వేలు దాటితే కష్టం.', 2000]])('Telugu amount “%s”', (message, sum) => {
  const { text, unsure } = readAmounts(plain(message));
  expect(unsure.includes(sum) || text.includes(String(sum))).toBe(true);
});
