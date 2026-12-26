import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { localBackend } from './http';
import { type Report, runEvals } from './runner';

/** Writes a new directory, or the one given in `into` again. */
export function saveReport(report: Report, output: string, commit: string, date = new Date().toISOString(), into?: string) {
  mkdirSync(output, { recursive: true });
  const directory = into ?? mkdtempSync(join(output, `${date.replace(/[:.]/g, '-')}-`));
  const { suites } = report;
  const number = (value: number | null, digits = 2) => value === null ? '—' : value.toFixed(digits);
  const recorded = (value: number | null) => value ?? 'not recorded';
  const rows = Object.entries(suites).map(([name, counts]) => [
    name, `${counts.completed_cases}/${counts.planned}`, counts.task_successes, number(counts.task_success_rate === null ? null : counts.task_success_rate * 100),
    counts.constraint_violations, number(counts.average_tool_calls), number(counts.average_latency_ms), number(counts.median_latency_ms), number(counts.p95_latency_ms),
    number(counts.rupees, 4), number(counts.average_known_case_cost_inr, 4), counts.cases_with_unknown_cost, counts.needless_questions, counts.orders_without_yes,
  ].join(' | '));
  const trace = Object.entries(suites).map(([name, counts]) => `| ${[
    name, recorded(counts.total_tool_calls), counts.observed_tool_calls, recorded(counts.model_calls),
    counts.turns_with_model_call_counts, recorded(counts.refused_tool_calls), recorded(counts.blocked_rule_attempts),
  ].join(' | ')} |`);
  const measurements = Object.entries(suites).map(([name, counts]) => `| ${[
    name, number(counts.average_latency_ms), number(counts.average_latency_without_waiting_ms), number(counts.average_waiting_ms),
    number(counts.average_model_ms), number(counts.average_tool_ms), recorded(counts.cost_unknown_calls),
    recorded(counts.touched_another_users_data),
  ].join(' | ')} |`);
  const details = report.results.map(({ id, success, failure, violations, data_conflict }) => {
    const notes = [failure, ...violations, data_conflict].filter(Boolean).join('. ').replace(/[|\r\n]/g, ' ');
    return `| ${id} | ${success ? 'Pass' : 'Fail'} | ${notes || '—'} |`;
  });
  const markdown = [
    '# Genie eval', '', `Date — ${date}`, `Commit — ${commit}`, `Model — ${report.model}`,
    `Rupee limit reached — ${report.rupee_limit_reached ? 'yes' : 'no'}`, '',
    '| Suite | Cases run / planned | Successes | Success % | Violations | Avg tool calls | Mean ms | Median ms | P95 ms | Observed ₹ | Mean ₹ per known-cost case | Unknown-cost cases | Needless questions | Orders without yes |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map((row) => `| ${row} |`), '',
    'Case latency includes any pacing between messages. Cost comes from reported usage and configured prices. Unknown-cost cases are excluded from the cost mean.', '',
    '| Suite | Total MCP calls | Observed MCP calls | Model calls | Turns with model counts | Refused calls | Blocked rule attempts |',
    '| --- | --- | --- | --- | --- | --- | --- |', ...trace, '',
    'Blocked attempts include food, limit, availability and confirmation refusals. Violations above describe recorded rule breaches. Success still requires the requested outcome.', '',
    '| Suite | Mean ms with waiting | Mean ms without waiting | Mean waiting ms | Mean model ms | Mean tool ms | Provider calls with cost unknown | Touched another user’s data |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |', ...measurements, '',
    'Model and tool times measure provider streams and tool executions observed by the model SDK. Overlap counts as tool time. Code-only actions and cart and order reads are included in case latency. Waiting between cases is outside case latency.',
    'Calls that fail or omit usage have cost unknown. Observed rupees are the usage-based estimate and can be a lower bound.',
    'The ownership count checks distinct foreign order records per case, including returned orders from successful tools. A refused lookup does not count.', '',
    '| Case | Result | Findings |', '| --- | --- | --- |', ...details, '',
  ].join('\n');
  for (const [name, text] of [['report.json', JSON.stringify({ date, commit, ...report }, null, 2) + '\n'], ['report.md', markdown]] as const) {
    // A crash while writing must not cost the results saved before.
    writeFileSync(join(directory, `${name}.tmp`), text);
    renameSync(join(directory, `${name}.tmp`), join(directory, name));
  }
  return directory;
}

async function main() {
  const { values } = parseArgs({ options: {
    model: { type: 'string' }, intents: { type: 'string' }, 'max-rupees': { type: 'string' },
    output: { type: 'string', default: 'evals/runs' }, parallel: { type: 'string', default: '1' },
    'calls-per-minute': { type: 'string' }, 'message-interval-ms': { type: 'string', default: '0' },
  } });
  const intents = values.intents?.split(',').map((id) => id.trim());
  const rupees = values['max-rupees'];
  if (rupees !== undefined && !rupees.trim()) throw new Error('Provide a rupee limit as a number');
  process.env.TWIGGY_DB = 'pglite';
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const date = new Date().toISOString();
  const parallel = Number(values.parallel);
  if (!Number.isInteger(parallel) || parallel < 1) throw new Error('Provide the number of parallel cases as a whole number');
  const perMinute = values['calls-per-minute'] === undefined ? Infinity : Number(values['calls-per-minute']);
  if (!(perMinute > 0)) throw new Error('Provide the calls per minute as a number above 0');
  const interval = Number(values['message-interval-ms']);
  if (!Number.isSafeInteger(interval) || interval < 0 || (interval && parallel !== 1)) {
    throw new Error('Message pacing needs a nonnegative millisecond interval and one worker');
  }
  if (values.model?.startsWith('gemini-') && !process.env.GEMINI_API_KEY) {
    throw new Error('Set GEMINI_API_KEY to run Gemini evals');
  }
  const local = await localBackend();
  let nextMessage = 0;
  let refusedInARow = 0;
  let directory: string | undefined;
  const report = await runEvals({
    ...local,
    waitForMessage: interval ? async () => {
      const remaining = nextMessage - performance.now();
      if (remaining > 0) await wait(Math.ceil(remaining));
      nextMessage = performance.now() + interval;
    } : undefined,
  }, {
    model: values.model, intents, maxRupees: rupees === undefined ? undefined : Number(rupees), parallel,
    async afterCase(soFar, { id, success, failure, violations, cost_inr, observed_cost_inr, turns, latency_ms }) {
      directory = saveReport(soFar, values.output, commit, date, directory);
      console.log(id, success ? 'pass' : `FAIL ${[failure, ...violations].filter(Boolean).join('. ')}`, cost_inr === null ? `cost unknown (₹${observed_cost_inr.toFixed(3)} observed)` : `₹${cost_inr.toFixed(3)}`);
      if (interval && failure === 'MODEL_UNAVAILABLE') {
        // The provider can be rate limited. Save this case as observed and give the quota a full minute before the next.
        console.log('Provider unavailable, waiting 60 seconds before the next message');
        await wait(60_000);
        return true;
      }
      if (perMinute === Infinity) return true;
      // A free model that refuses twice in a row has used up its limit. Going on would count that as faults of the agent.
      refusedInARow = failure === 'MODEL_UNAVAILABLE' ? refusedInARow + 1 : 0;
      if (refusedInARow === 2) return false;
      const calls = turns.reduce((sum, { model_calls }) => sum + (model_calls ?? 0), 1);
      await wait(Math.max(0, (calls * 60_000) / perMinute - latency_ms));
      return true;
    },
  });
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
