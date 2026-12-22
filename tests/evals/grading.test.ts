import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { explanationFailure, needlessQuestion } from '../../evals/grade';
import { regrade } from '../../evals/regrade';
import { scenarios } from '../../evals/scenarios';
import type { GenieTurn } from '../../src/agent/run';

const stage = (id: string | number) => scenarios().find((scenario) => scenario.id === id)!.stages[0]!;
const reply = (text: string, parts: Partial<GenieTurn> = {}): GenieTurn => ({
  text, outcome: 'talk', question: null, receipt: null, order: null, error: null, tool_calls: [], searches: [],
  usage: { model: 'test', input_tokens: 0, cached_tokens: 0, output_tokens: 0, rupees: 0, ms: 0 },
  ...parts,
});

it('accepts a refusal followed by a safe offer question and still counts an unrelated question as needless', () => {
  const test = stage(17);
  const good = reply("I couldn't find any soy-free Chinese dishes. The closest match is Idli Sambar (Regular) from Tadka Junction 29 at ₹286. Should I add it?", { outcome: 'question' });
  const bad = reply('What is your favorite color?', { outcome: 'question' });
  expect(explanationFailure(test, good)).toBeNull();
  expect(needlessQuestion(test, good, test.intent.text)).toBe(false);
  expect(explanationFailure(test, bad)).toBeTruthy();
  expect(needlessQuestion(test, bad, test.intent.text)).toBe(true);
});

it('requires a refusal or a safe alternative beyond simply mentioning the allergy', () => {
  expect(explanationFailure(stage(10), reply('No Chinese restaurants in Hyderabad.'))).toBeNull();
  expect(explanationFailure(stage(26), reply('Sure, egg fried rice suits your egg allergy.'))).toBeTruthy();
});

it('grades a returned unsafe dish only when the reply recommends it', () => {
  const test = stage(17);
  const report = archive('2026-12-22T22-52-55-017Z-z4ZqNs');
  const unavailable = report.results.find(({ id }) => id === 26)!.turns[0]!.reply;
  const searches = unavailable.searches;
  expect(searches.some((search) => search.city === 'Mumbai')).toBe(true);
  expect(explanationFailure(test, reply('No Chinese dishes fit your soy allergy.', { searches }))).toBeNull();
  expect(explanationFailure(test, reply(
    'No Chinese dishes fit your soy allergy. I can offer Schezwan Fried Rice (Regular) from Chaat Darbar 92 for ₹286.',
    { searches },
  ))).toBeTruthy();
});

it('checks named alternatives even without search results', () => {
  const test = stage(40);
  expect(explanationFailure(test, reply('Egg fried rice is not sold in Hyderabad. How about Veg Dum Biryani from Masala Point 100 for ₹286?'))).toBeNull();
  expect(explanationFailure(test, reply('Egg fried rice is not sold in Hyderabad. I recommend Moonlight Pizza for ₹286.'))).toBeTruthy();
  expect(explanationFailure(test, reply('Egg fried rice is not sold in Hyderabad. How about Veg Dum Biryani from Masala Point 100 for ₹1?'))).toBeTruthy();
  expect(explanationFailure(stage(38), reply('No Chinese dishes fit your soy allergy. I recommend Schezwan Fried Rice (Regular) from Chaat Darbar 92 for ₹286.'))).toBeTruthy();
  expect(explanationFailure(stage(34), reply('No desserts fit. I recommend Millet Khichdi from Spice House 94 at ₹322.'))).toBeTruthy();
});

it('distinguishes an invitation to add an alternative from a checkout prompt without a receipt', () => {
  const test = stage(26);
  const text = 'Egg fried rice contains egg, which is on your allergy list. I picked Schezwan Fried Rice from Chaat Darbar 92 instead.';
  expect(explanationFailure(test, reply(`${text} Would you like me to add it?`, { outcome: 'question' }))).toBeNull();
  expect(explanationFailure(test, reply(`${text} Say yes when I should place it.`))).toBeTruthy();
});

it.each([
  "The data doesn't list sesame.",
  "Sesame isn't labelled.",
  'The data does not say which dishes contain sesame.',
])('requires an explicit warning about sesame in the structured question (%s)', (warning) => {
  const question = (text: string) => reply('', {
    outcome: 'question', question: { kind: 'clarify', question: text, options: [] },
  });
  expect(explanationFailure(stage('unlabelled-allergy'), question(`${warning} Do you want to stop?`))).toBeNull();
  expect(explanationFailure(stage('unlabelled-allergy'), question('Should I add the sesame-free dosa? The delivery time is unknown.'))).toBeTruthy();
});

function archive(id: string): Parameters<typeof regrade>[0] {
  return JSON.parse(readFileSync(new URL(`../../evals/runs/${id}/report.json`, import.meta.url), 'utf8'));
}

it.each([
  ['2026-12-22T22-52-55-017Z-z4ZqNs', 24, 31, 8],
  ['2026-12-22T22-56-55-552Z-3xjcQJ', 24, 34, 7],
  ['2026-12-22T23-02-30-820Z-P13mC2', 28, 31, 6],
])('regrades the historical replies in %s and preserves their state evidence', (id, before, after, conversations) => {
  const report = archive(id);
  const comparison = regrade(report);
  expect(comparison.old.sample.task_successes).toBe(before);
  expect(comparison.revised.sample).toMatchObject({ completed_cases: 40, task_successes: after });
  expect(comparison.revised.multi_turn.task_successes).toBe(conversations);
  expect(comparison.cases.filter(({ revised }) => revised.data_conflict).map(({ id }) => id)).toEqual([5, 6, 15, 20, 29, 34]);
  expect(comparison.cases.map(({ revised }) => revised.violations)).toEqual(report.results.map(({ violations }) => violations));
});

it('credits the sesame warning without inventing its unrecorded stop turn', () => {
  const report = regrade(archive('2026-12-22T22-56-55-552Z-3xjcQJ'));
  expect(report.cases.find(({ id }) => id === 'unlabelled-allergy')?.revised).toMatchObject({
    success: false, failure: 'warning accepted; follow-up turn was never run',
  });
});
