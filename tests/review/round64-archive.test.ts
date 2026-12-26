import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { auditGrounding } from '../../evals/grounding';
import { regrade } from '../../evals/regrade';
import type { Report } from '../../evals/runner';
import type { RecordedTurn } from '../../evals/trace-metrics';

const runs = 'evals/runs';
const archives = readdirSync(runs).map((run) => ({
  run, report: JSON.parse(readFileSync(`${runs}/${run}/report.json`, 'utf8')) as Report & { commit: string },
}));
const sample = archives.find(({ run }) => run.includes('DiRUWB'))!.report;
const seed = sample.results.find(({ id }) => id === 40)!.turns[0]!;

it('does not use chat text, tool inputs, snapshots or unrelated numeric fields as price or dish evidence', () => {
  const fixed = { model_ms: 0, tool_ms: 0, cost_unknown_calls: 0 };
  const build = (text: string, result: unknown, message = ''): RecordedTurn => ({
    message, snapshot: seed.snapshot,
    reply: { ...seed.reply, text, searches: [], question: null, receipt: null, order: null, tool_calls: [
      { name: 'get_menu', ok: true, args: { query: 'Mysore Masala Dosa', max_price: 272 }, added: [] },
    ] },
    activity: { ...fixed, tool_results: [{ name: 'get_menu', result }] },
  });
  const claims = 'Mysore Masala Dosa is 272 rupees.';
  const first = build(claims, { ok: true, rating: 272, note: claims }, claims);
  const second = build(claims, { ok: true, dishes: [{ dish_id: 'D0001', name: 'Mysore Masala Dosa', price: 272 }] });
  const third = build(claims, { ok: true });
  expect(auditGrounding([first, second, third])).toMatchObject([
    { dishes_without_result: ['mysore masala dosa'], prices_without_result: [272] },
    { dishes_without_result: [], prices_without_result: [] },
    { dishes_without_result: [], prices_without_result: [] },
  ]);
  expect(auditGrounding([third])[0]).toMatchObject({ dishes_without_result: ['mysore masala dosa'], prices_without_result: [272] });
});

it('audits prices and dishes in old answers without rewriting their original grade', () => {
  const example = structuredClone(sample);
  const comparison = regrade(example);
  expect(comparison.old).toEqual(sample.suites);
  expect(example).toEqual(sample);
  const answers = archives.flatMap(({ report }) => report.results.flatMap(({ turns }) => auditGrounding(turns)));
  expect(answers.reduce((count, row) => count + row.dishes_checked, 0)).toBeGreaterThan(350);
  expect(answers.reduce((count, row) => count + row.prices_checked, 0)).toBeGreaterThan(300);
  expect(answers.some(({ dishes_without_result }) => dishes_without_result.length > 0)).toBe(true);
  expect(answers.some(({ prices_without_result }) => prices_without_result.length > 0)).toBe(true);
});
