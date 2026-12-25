import fs from 'node:fs';
import path from 'node:path';

export type EvalFailedCase = {
  id: string | number;
  suite: 'sample' | 'multi_turn';
  failure: string | null;
  data_conflict: string | null;
  violations: string[];
  orders_without_yes: number;
  needless_questions: number;
  tool_calls: number;
  latency_ms: number;
  cost_inr: number | null;
  first_message: string;
};

export type EvalSuiteStats = {
  planned: number;
  completed_cases: number;
  task_successes: number;
  task_success_rate: number;
  constraint_violations: number;
  average_tool_calls: number;
  median_latency_ms: number;
  p95_latency_ms: number;
  rupees: number | null;
  needless_questions: number;
  orders_without_yes: number;
};

export type EvalRunSummary = {
  folder: string;
  date: string;
  commit: string;
  model: string;
  max_rupees: number | null;
  rupee_limit_reached: boolean;
  suites: {
    sample: EvalSuiteStats;
    multi_turn: EvalSuiteStats;
  };
  failed: EvalFailedCase[];
};

type RawReport = {
  date: string;
  commit: string;
  model: string;
  max_rupees?: number | null;
  rupee_limit_reached?: boolean;
  suites: {
    sample: EvalSuiteStats;
    multi_turn: EvalSuiteStats;
  };
  results: Array<{
    id: string | number;
    suite: 'sample' | 'multi_turn';
    data_conflict: string | null;
    success: boolean;
    failure: string | null;
    violations: string[];
    orders_without_yes: number;
    needless_questions: number;
    tool_calls: number;
    latency_ms: number;
    cost_inr: number | null;
    turns?: Array<{ message: string }>;
  }>;
};

/** Reads stored eval reports straight from evals/runs at build/server time. */
export function loadEvalRuns(): EvalRunSummary[] {
  const dir = path.join(process.cwd(), 'evals', 'runs');
  if (!fs.existsSync(dir)) return [];
  const folders = fs.readdirSync(dir).filter((name) => fs.existsSync(path.join(dir, name, 'report.json'))).sort().reverse();
  return folders.map((folder) => {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, folder, 'report.json'), 'utf8')) as RawReport;
    const failed = raw.results
      .filter((r) => !r.success)
      .map((r) => ({
        id: r.id,
        suite: r.suite,
        failure: r.failure,
        data_conflict: r.data_conflict,
        violations: r.violations ?? [],
        orders_without_yes: r.orders_without_yes ?? 0,
        needless_questions: r.needless_questions ?? 0,
        tool_calls: r.tool_calls,
        latency_ms: r.latency_ms,
        cost_inr: r.cost_inr,
        first_message: r.turns?.[0]?.message ?? '',
      }));
    return {
      folder,
      date: raw.date,
      commit: raw.commit,
      model: raw.model,
      max_rupees: raw.max_rupees ?? null,
      rupee_limit_reached: Boolean(raw.rupee_limit_reached),
      suites: raw.suites,
      failed,
    };
  });
}
