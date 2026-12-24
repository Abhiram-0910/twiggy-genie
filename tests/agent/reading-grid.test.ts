import { expect, it } from 'vitest';
import { readBans } from '@/agent/bans';
import { readLimits } from '@/agent/limits';

// Single sentences did not stop the next review from finding another one. These put every shape together with every food or price.
it('200 for each and 500 for all: no wording loses a limit', () => {
  const low = ['under 200', '200 max', 'under ₹200', '200 rs se kam', 'within 200 rupees', 'below rs. 200', '₹200 tak', 'under रु. 200', '200 रु. से कम'];
  const texts = low.flatMap((a) => ['under 500', '500 max', 'at most ₹500', 'max 500', 'budget 500'].flatMap((b) => ['per plate', 'each', 'a piece', '/plate', 'per portion', 'har plate'].flatMap((e) => [
    ...['total', 'in total', 'altogether', 'in all'].flatMap((w) => [`${a} ${e}, ${b} ${w}`, `${b} ${w} and ${a} ${e}`, `${b} ${w}, ${a} ${e}`, `${b} ${w} ${a} ${e}`]),
    `${b} and ${a} ${e}`, `${a} ${e} and ${b}`, `${b}, ${e} ${a}`,
  ])));
  expect(texts.filter((text) => { const { max_price, max_total } = readLimits(text); return max_price !== 200 || !max_total || max_total > 500; })).toEqual([]);
});

const foods = ['dairy', 'eggs', 'peanuts', 'paneer', 'gluten'];
const wrong = (shapes: string[], both: boolean) => shapes.flatMap((shape) => foods.flatMap((a) => foods.filter((b) => a !== b).map((b) => ({ a, b, text: shape.replace(/\bA\b/g, a).replace(/\bB\b/g, b) }))))
  .filter(({ a, b, text }) => { const found = (readBans(text).exclude_allergens ?? []).map((food) => food.replace(/^egg$/, 'eggs')); return !found.includes(a) || found.includes(b) !== both; }).map(({ text }) => text);

it('two allergies are two, however they are joined', () => expect(wrong([
  'allergic to A and B', 'allergic to A plus B', 'allergic to A as well as B', 'allergic to A along with B', 'allergic to A, also to B', 'allergic to A but also B', 'A and B allergy', 'A allergy plus B', 'A allergy, also B',
  'my son is allergic to A, my wife to B', 'allergies: A, B', 'allergic to A or B', 'allergic to A, and badly to B', 'allergic to A and could react to B', 'I am allergic to A. Also B.', 'allergic to A; also avoid B',
  'avoid A and B', 'no A and no B', 'allergic to A and very strongly B', 'A allergy, plus a severe B one', 'I have two allergies, A and B', 'A aur B se allergy hai',
], true)).toEqual([]));

it('a wish beside an allergy stays a wish', () => expect(wrong([
  'I am allergic to A. I want B', 'A allergy, B please', 'allergic to A but B is fine', 'no A, B please', 'I have a A allergy and want B', 'I want B but I am allergic to A', 'allergic to A so B please', 'A se allergy hai, B chahiye',
  'A nahi, B chahiye', 'allergic to A, love B', 'show me B, no A', 'allergic to A and I would like some B', 'order B for me, my friend is allergic to A', 'allergic to A and can I get B', 'allergic to A, two B tikka',
  'allergic to A and craving B', 'allergic to A, change it to B', 'allergic to A not B', 'allergic to A, 2 naan plus B', 'allergic to A and in the mood for B',
], false)).toEqual([]));
