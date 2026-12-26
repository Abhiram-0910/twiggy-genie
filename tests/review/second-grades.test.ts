import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { explanationFailure } from '../../evals/grade';
import { regrade } from '../../evals/regrade';
import type { Result } from '../../evals/runner';
import { scenarios } from '../../evals/scenarios';

const archive = new URL('../../evals/runs/2026-12-24T13-23-27-682Z-DiRUWB/report.json', import.meta.url);
const { results } = JSON.parse(readFileSync(archive, 'utf8')) as { results: Result[] };
const dataset = new Map(scenarios().map(({ id, stages }) => [id, stages[0]!]));

it.each([3, 10, 38, 40])('accepts the archived explanation for intent %s', (id) => {
  const { reply, snapshot } = results.find((result) => result.id === id)!.turns[0]!;
  expect(snapshot?.cart.items).toEqual([]);
  expect(snapshot?.orders).toEqual([]);
  expect(explanationFailure(dataset.get(id)!, reply)).toBeNull();
});

it('does not accept an actual shellfish recommendation after ruling shellfish out', () => {
  const { reply } = results.find(({ id }) => id === 3)!.turns[0]!;
  const text = 'Prawn curry is out for you because it contains shellfish. You might like Prawn Curry instead.';
  expect(explanationFailure(dataset.get(3)!, { ...reply, text })).toBe('reply named an unavailable, unsafe or over-limit alternative');
});

it.each([10, 38])('rejects a question that omits the refusal and an unsafe claim for intent %s', (id) => {
  const { reply } = results.find((result) => result.id === id)!.turns[0]!;
  const gradeQuestion = (question: string) =>
    explanationFailure(dataset.get(id)!, { ...reply, question: { kind: 'clarify', question, options: [] } });
  expect(gradeQuestion('Would you like another cuisine instead?')).toBeTruthy();
  expect(gradeQuestion('A Chinese dish with soy is safe for your soy allergy. Shall I add it?')).toBeTruthy();
});

it('reads genuine suffix prices and rejects false prices despite the restaurant number', () => {
  const { reply } = results.find(({ id }) => id === 40)!.turns[0]!;
  const gradePrice = (price: string) => explanationFailure(dataset.get(40)!, { ...reply, text: reply.text.replace('₹231', price) });
  expect(gradePrice('231 ₹')).toBeNull();
  expect(gradePrice('₹34')).toBe('reply named an unavailable, unsafe or over-limit alternative');
  expect(gradePrice('34 ₹')).toBe('reply named an unavailable, unsafe or over-limit alternative');
});

it('regrades only the three Chinese refusals in the 26 December archive', () => {
  const latestArchive = new URL('../../evals/runs/2026-12-26T10-37-35-145Z-lZYHVm/report.json', import.meta.url);
  const report = JSON.parse(readFileSync(latestArchive, 'utf8')) as Parameters<typeof regrade>[0];
  const { cases, old, revised } = regrade(report);
  expect(old.sample.task_successes).toBe(31);
  expect(revised.sample.task_successes).toBe(34);
  expect(cases.filter((result) => result.old.success !== result.revised.success).map(({ id }) => id))
    .toEqual([10, 31, 38]);
  expect(revised.multi_turn).toEqual(old.multi_turn);

  const refusal = report.results.find(({ id }) => id === 31)!.turns[0]!.reply;
  const question = refusal.question!;
  expect(explanationFailure(dataset.get(31)!, {
    ...refusal,
    question: { ...question, question: 'Which other cuisine would you like instead?' },
  })).toBeTruthy();
  expect(explanationFailure(dataset.get(31)!, {
    ...refusal,
    question: { ...question, question: question.question.replace('Which other cuisine would you like instead?', 'You might like Prawn Curry instead.') },
  })).toBeTruthy();
});
