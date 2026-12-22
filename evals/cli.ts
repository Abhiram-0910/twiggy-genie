import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { localBackend } from './http';
import { runEvals } from './runner';

export async function saveReport(report: Awaited<ReturnType<typeof runEvals>>, output: string, commit: string, date = new Date().toISOString()) {
  await mkdir(output, { recursive: true });
  const directory = await mkdtemp(join(output, `${date.replace(/[:.]/g, '-')}-`));
  const { suites } = report;
  const number = (value: number | null, digits = 2) => value === null ? '—' : value.toFixed(digits);
  const rows = Object.entries(suites).map(([name, counts]) => [
    name, `${counts.completed_cases}/${counts.planned}`, counts.task_successes, number(counts.task_success_rate === null ? null : counts.task_success_rate * 100),
    counts.constraint_violations, number(counts.average_tool_calls), number(counts.median_latency_ms), number(counts.p95_latency_ms),
    number(counts.rupees, 4), counts.cases_with_unknown_cost, counts.needless_questions, counts.orders_without_yes,
  ].join(' | '));
  const details = report.results.map(({ id, success, failure, violations, data_conflict }) => {
    const notes = [failure, ...violations, data_conflict].filter(Boolean).join('. ').replace(/[|\r\n]/g, ' ');
    return `| ${id} | ${success ? 'Pass' : 'Fail'} | ${notes || '—'} |`;
  });
  const markdown = [
    '# Genie eval', '', `Date — ${date}`, `Commit — ${commit}`, `Model — ${report.model}`,
    `Rupee limit reached — ${report.rupee_limit_reached ? 'yes' : 'no'}`, '',
    '| Suite | Cases run / planned | Successes | Success % | Violations | Avg tool calls | Median ms | P95 ms | Observed ₹ | Unknown-cost cases | Needless questions | Orders without yes |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map((row) => `| ${row} |`), '',
    '| Case | Result | Findings |', '| --- | --- | --- |', ...details, '',
  ].join('\n');
  await Promise.all([
    writeFile(join(directory, 'report.json'), JSON.stringify({ date, commit, ...report }, null, 2) + '\n', { flag: 'wx' }),
    writeFile(join(directory, 'report.md'), markdown, { flag: 'wx' }),
  ]);
  return directory;
}

async function main() {
  const { values } = parseArgs({ options: {
    model: { type: 'string' }, intents: { type: 'string' }, 'max-rupees': { type: 'string' },
    output: { type: 'string', default: 'evals/runs' },
  } });
  const intents = values.intents?.split(',').map((id) => id.trim());
  const rupees = values['max-rupees'];
  if (rupees !== undefined && !rupees.trim()) throw new Error('Provide a rupee limit as a number');
  process.env.TWIGGY_DB = 'pglite';
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const date = new Date().toISOString();
  const report = await runEvals(await localBackend(), {
    model: values.model, intents, maxRupees: rupees === undefined ? undefined : Number(rupees),
  });
  const directory = await saveReport(report, values.output, commit, date);
  console.log(directory);
  console.table(report.suites);
  if (report.rupee_limit_reached || report.results.some(({ success }) => !success)) process.exitCode = 1;
}


if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Could not run the eval');
    process.exitCode = 1;
  });
}
