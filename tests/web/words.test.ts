import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { WORDS } from '@/components/words';
import { hi } from '@/components/words/hi';
import { te } from '@/components/words/te';
import { longCheck, needsSecondYes, noteWords, ruleWords, shortCheck } from '@/components/lib/rule-words';
import { refusalWords } from '@/components/lib/refusal-words';
import { REFUSAL_CODES, type Catalog, type Profile, type Receipt } from '@/contract';
import { buildReceipt } from '@/domain/receipt';
import { KEYS as RANKING } from '@/domain/ranking';
import { searchCatalog } from '@/domain/search';
import dishes from '../../data/twiggy_genie_v1/dishes.json';
import restaurants from '../../data/twiggy_genie_v1/restaurants.json';
import { languageCheck } from '../../scripts/language-check';

const KEYS = Object.keys(hi) as (keyof typeof hi)[];
const SCRIPT = { hi: /\p{Script=Devanagari}/u, te: /\p{Script=Telugu}/u };
const gaps = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(([gap]) => gap).sort();
const files = execSync("git ls-files -co --exclude-standard src/components 'src/app/(web)/(app)'").toString().split('\n').filter((file) => /\.tsx?$/.test(file) && !file.includes('components/words/') && !file.includes('components/site/'));
const source = files.map((file) => readFileSync(file, 'utf8')).join('\n');

describe('the two dictionaries', () => {
  it('hold the same sentences with the same gaps, each in its own script', () => {
    expect(Object.keys(te)).toEqual(KEYS);
    for (const key of KEYS) {
      for (const [name, book] of [['hi', hi], ['te', te]] as const) {
        expect(gaps(book[key]), `${name}: ${key}`).toEqual(gaps(key));
        if (!/^[^\p{L}]*$/u.test(book[key].replace(/\{\w+\}/g, ''))) expect(book[key], `${name}: ${key}`).toMatch(SCRIPT[name]);
        expect(book[key], `${name}: ${key}`).not.toMatch(name === 'hi' ? SCRIPT.te : SCRIPT.hi);
      }
    }
  });
  it('hold nothing that no page says', () => {
    // A name of a food or an auth error comes in from outside, so it stands in no page.
    // The reasons for a place in the results come from the list that sorts them.
    const outside = [...Object.values(RANKING).flatMap(({ first, next, same }) => [first, next, same]), 'The only one that fits.', 'Peanut', 'Tree nut', 'Dairy', 'Gluten', 'Egg', 'Soy', 'Shellfish', 'Invalid email or password', 'User already exists. Use another email.', 'The data has no delivery fee, tax or discount. The total is the sum of the dishes.',
      'Your address has no map point, so the arrival time is measured to the middle of the city.', 'Mild', 'Could not reach the server. Check your connection, then try again.', 'Could not reach the server. Check your connection and look if it was done, then try again.'];
    expect(KEYS.filter((key) => !source.includes(key) && !outside.includes(key))).toEqual([]);
  });
  it('a sentence that is missing falls back to English on the page, and names itself here', () => {
    const wanted = [...source.matchAll(/\bt(?:\.any)?\('((?:[^'\\]|\\.)+)'/g)].map(([, text]) => text!);
    expect(wanted.length).toBeGreaterThan(200);
    expect(wanted.filter((text) => !(text in hi))).toEqual([]);
    expect(WORDS.te.any('Not in the book')).toBe('Not in the book');
  });
});

describe('a bill in Hindi and Telugu', () => {
  const catalog = { restaurants, dishes } as unknown as Catalog;
  const dish = catalog.dishes.find(({ id }) => id === 'D0618')!;
  const place = catalog.restaurants.find(({ id }) => id === dish.restaurant_id)!;
  const base: Profile = { city: 'Bengaluru', diet: 'veg', allergens: ['peanut', 'tree_nut'], unlabelled_allergies: [], budget: null, address: null };
  const bill = (profile: Partial<Profile>, limits: object = {}, quantity = 1): Receipt => buildReceipt({
    profile: { ...base, ...profile }, restaurant: { ...place, restaurant_id: place.id }, lines: [{ dish, quantity }], kitchen: [dish],
    delivery: { eta_minutes: 19, prep_minutes: 12, travel_minutes: 7, distance_km: 2.1, measured_to: 'city_middle', address: null }, ...limits,
  });
  const said = (receipt: Receipt, language: 'hi' | 'te') => receipt.checks.flatMap((check) => [longCheck(check, receipt, WORDS[language]), shortCheck(check, receipt, WORDS[language])]).join('\n');

  it.each(['hi', 'te'] as const)('%s: foods, total and limits are those of the receipt, and no English is left', (language) => {
    const text = said(bill({}, { max_total: 300, max_eta_minutes: 30 }), language);
    for (const part of [WORDS[language].any('Peanut'), WORDS[language].any('Tree nut'), '₹272', '₹300', '19', '30']) expect(text).toContain(part);
    expect(text).not.toMatch(/[a-z]{3,}/i);
    expect(said(bill({ diet: 'nonveg', allergens: [] }), language)).not.toMatch(/₹300|[a-z]{3,}/i);
  });
  it.each(['hi', 'te'] as const)('%s: a check that failed never reads like one that passed', (language) => {
    const failed = bill({ allergens: ['dairy'], diet: 'jain' }, { max_total: 200, max_eta_minutes: 5 });
    const good = bill({ allergens: [] }, { max_total: 300, max_eta_minutes: 30 });
    for (const [i, check] of failed.checks.entries()) {
      if (check.passed) continue;
      for (const words of [longCheck, shortCheck]) expect(words(check, failed, WORDS[language])).not.toBe(words(good.checks[i]!, good, WORDS[language]));
    }
    expect(failed.checks.filter(({ passed }) => !passed).length).toBeGreaterThan(1);
  });
  it.each(['hi', 'te'] as const)('%s: what the data cannot tell keeps its food', (language) => {
    const notes = bill({ allergens: ['dairy'], unlabelled_allergies: ['mustard'] }).not_known.map((note) => noteWords(note, WORDS[language]));
    expect(notes).toHaveLength(5); // the fifth says until when cancelling costs nothing (D358)
    for (const note of notes) expect(note.replace('Mustard', '')).not.toMatch(/[a-z]{3,}/i);
    expect(notes[0]).toMatch(/^Mustard: /);
    expect(notes[1]).toContain(WORDS[language].any('Dairy'));
  });
  it.each(['hi', 'te'] as const)('%s: the second question names the total and what it passes', (language) => {
    expect(needsSecondYes(bill({ budget: 250 }), WORDS[language])).toMatch(/₹272.*₹250|₹250.*₹272/);
    expect(needsSecondYes(bill({}, {}, 10), WORDS[language])).toMatch(/₹2,720.*₹2,000/);
  });
  it.each(['hi', 'te'] as const)('%s: every rule of a search and every refusal has its words', (language) => {
    const { counts } = searchCatalog(catalog, { ...base, city: 'Pune' }, { veg_only: true, open_only: true, limit: 10, max_spice: 1, max_price: 250, min_rating: 4.2, max_eta_minutes: 20 });
    for (const count of counts) if (count.rule !== 'city') expect(ruleWords(count, WORDS[language]).label).toMatch(SCRIPT[language]);
    for (const code of REFUSAL_CODES) expect(refusalWords({ code, message: 'In English.' }, WORDS[language]), code).toMatch(SCRIPT[language]);
    expect(refusalWords({ code: 'TEMPORARY_ERROR', message: 'The connection was cut off while I placed the order, so I cannot say if it went through. Check your orders before you try again.' }, WORDS[language])).toBe((language === 'hi' ? hi : te)['The connection was cut off while I placed the order, so I cannot say if it went through. Check your orders before you try again.']);
  });
});

it('docs/language-check.md holds what the code says today', () => expect(readFileSync('docs/language-check.md', 'utf8')).toBe(languageCheck()));
