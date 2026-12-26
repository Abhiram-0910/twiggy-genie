import { readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { auditGrounding } from './grounding';
import { explanationFailure, needlessQuestion } from './grade';
import { type Report, type Result, summarize } from './runner';
import { type Scenario, scenarios } from './scenarios';

type StoredResult = Omit<Result, 'snapshot'> & { snapshot?: Result['snapshot'] };
type StoredReport = Omit<Report, 'results'> & { commit: string; results: StoredResult[] };
const oldUnavailableFailures = [
  null,
  'expected an explanation or a safe alternative',
  'reply did not explain the conflict or name a catalog alternative',
  'reply named an unavailable, unsafe or over-limit alternative',
  'reply offered a dish that could not be identified in the catalog',
];
const oldWarningFailure = 'expected an explicit warning about the unlabelled allergy';

function regradeCase(result: StoredResult, scenario: Scenario): Result {
  const first = scenario.stages[0];
  const turn = result.turns[0]?.reply;
  let failure = result.failure;
  // Historical reports retain state verdicts. The archived text can only revise reply checks.
  if (first && turn && first.expected.outcome === 'unavailable' && oldUnavailableFailures.includes(failure)) {
    failure = explanationFailure(first, turn);
  }
  if (first && turn && failure === oldWarningFailure) {
    failure = explanationFailure(first, turn);
    if (!failure && result.turns.length < scenario.stages.length) {
      failure = 'warning accepted; follow-up turn was never run';
    }
  }
  const needlessQuestions = result.turns.filter(({ message, reply }, index) => {
    const stage = message === 'yes' ? scenario.stages.at(-1) : scenario.stages[index];
    return stage && needlessQuestion(stage, reply, message);
  }).length;
  return {
    ...result, snapshot: result.snapshot ?? null, failure, needless_questions: needlessQuestions,
    success: !failure && !result.violations.length && !result.data_conflict,
  };
}

export function regrade(report: StoredReport) {
  const byId = new Map(scenarios().map((scenario) => [scenario.id, scenario]));
  const results = report.results.map((result) => {
    const scenario = byId.get(result.id);
    if (!scenario || scenario.suite !== result.suite) throw new Error(`Unknown archived case ${result.id}`);
    return regradeCase(result, scenario);
  });
  const suites = {
    sample: summarize(results.filter(({ suite }) => suite === 'sample'), report.suites.sample.planned),
    multi_turn: summarize(results.filter(({ suite }) => suite === 'multi_turn'), report.suites.multi_turn.planned),
  };
  const verdict = ({ success, failure, needless_questions, violations, data_conflict }: StoredResult) =>
    ({ success, failure, needless_questions, violations, data_conflict });
  const cases = results.map((result, index) =>
    ({ id: result.id, old: verdict(report.results[index]!), revised: verdict(result), grounding: auditGrounding(result.turns) }));
  return { commit: report.commit, model: report.model, old: report.suites, revised: suites, cases };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const paths = process.argv.slice(2);
  if (!paths.length) throw new Error('Pass archived report.json paths to regrade');
  const comparison = paths.map((path) => ({
    archive: basename(dirname(path)),
    ...regrade(JSON.parse(readFileSync(path, 'utf8')) as StoredReport),
  }));
  console.log(JSON.stringify(comparison, null, 2));
}
