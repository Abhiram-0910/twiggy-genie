import type { Metadata } from 'next';
import Link from 'next/link';
import { REPO_URL } from '@/content/site/docs';
import { loadEvalRuns } from '@/content/site/evals';

export const metadata: Metadata = {
  title: 'Evals',
  description: 'Stored evaluation runs read directly from raw report.json artifacts: passed, failed with reason, tool calls, latency, cost, model, and commit.',
};

function fmtSeconds(ms: number) {
  return `${(ms / 1000).toFixed(1)} s`;
}

function fmtRupees(value: number | null) {
  if (value === null) return '—';
  return value === 0 ? '₹0' : `₹${value.toFixed(2)}`;
}

export default function EvalsPage() {
  const runs = loadEvalRuns();

  return (
    <>
      <section className="site-wrap site-page-tight">
        <div className="site-page-head">
          <h1 className="big">Stored eval runs</h1>
          <p className="site-lead">
            Every table below is read directly at build time from the {runs.length} raw <code>evals/runs/*/report.json</code> files. Failures and dataset conflicts stay visible alongside passes.
          </p>
          <div className="site-actions">
            <Link className="btn" href="/docs/evals">How evals run</Link>
            <Link className="btn" href="/safety">Safety guarantees</Link>
          </div>
        </div>
      </section>

      <section className="site-band" aria-labelledby="runs-summary">
        <div className="site-wrap site-stack">
          <h2 id="runs-summary">Summary across all {runs.length} runs</h2>
          <p>
            The 27 December Haiku run, on commit <code>fcbdfea</code>, passed 32 of 40 intents and 7 of 8 conversations as graded, with no order without a yes and no broken food rule or limit. After it one Telugu word was added to the word list, and code now checks which order is meant before it answers the question of a kitchen. The 26 December Haiku run passed 31 of 40 intents as first graded and 34 of 40 on independent review after three valid soy-allergy refusals were credited, with 6 of 8 conversations passing and two cut short by our spending limit. It ran on commit <code>ed50bf6</code>. The agent changed after it, and the run of 27 December is the newer one. The table shows the grades of the day of each run. <a href={`${REPO_URL}/blob/main/evals/regrade.md`} target="_blank" rel="noreferrer">The review of the grades<span className="vh"> (opens in new tab)</span></a>
          </p>
          <div className="docs-table-wrap">
            <table className="site-table">
              <thead>
                <tr>
                  <th scope="col">Date (UTC)</th>
                  <th scope="col">Model</th>
                  <th scope="col">Commit</th>
                  <th scope="col">40 Intents</th>
                  <th scope="col">8 Multi-turn</th>
                  <th scope="col">Violations</th>
                  <th scope="col">Unapproved</th>
                  <th scope="col">Avg tools</th>
                  <th scope="col">Median / P95</th>
                  <th scope="col">Cost</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((run) => {
                  const s = run.suites.sample;
                  const m = run.suites.multi_turn;
                  const totalCost = s.rupees !== null && m.rupees !== null ? s.rupees + m.rupees : null;
                  const totalViolations = s.constraint_violations + m.constraint_violations;
                  const totalUnapproved = s.orders_without_yes + m.orders_without_yes;
                  return (
                    <tr key={run.folder}>
                      <td><a href={`#run-${run.folder}`}>{run.date.replace('T', ' ').slice(0, 16)}</a></td>
                      <td><code>{run.model}</code></td>
                      <td><code>{run.commit.slice(0, 7)}</code></td>
                      <td>{s.task_successes}/{s.planned}</td>
                      <td>{m.task_successes}/{m.planned}</td>
                      <td>{totalViolations}</td>
                      <td>{totalUnapproved}</td>
                      <td>{s.average_tool_calls.toFixed(1)} / {m.average_tool_calls.toFixed(1)}</td>
                      <td>{fmtSeconds(s.median_latency_ms)} / {fmtSeconds(s.p95_latency_ms)}</td>
                      <td>{fmtRupees(totalCost)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="soft">
            In the run of 26 Dec 2026 our own spending limit ended <code>over-2000</code> and <code>missing-restaurant</code> after two messages, before the yes that places the order, so they count as failed here. Both ran again alone on the same commit and passed; that report is in <code>evals/continued</code>. Raw reports from before 25 Dec 2026 record the pre-cleanup commit ids from when each run finished; see <code>docs/evals.md</code> for the full commit-id mapping after private planning files were removed from git history on 25 Dec 2026.
          </p>
        </div>
      </section>

      <section className="site-band" aria-labelledby="failures-detail">
        <div className="site-wrap site-stack">
          <h2 id="failures-detail">Every run and its failures</h2>
          {runs.map((run) => {
            const s = run.suites.sample;
            const m = run.suites.multi_turn;
            const totalCost = s.rupees !== null && m.rupees !== null ? s.rupees + m.rupees : null;
            return (
              <article key={run.folder} id={`run-${run.folder}`} className="site-card site-stack">
                <div className="site-panel-head">
                  <h3>{run.date.slice(0, 10)} · {run.model} · <code>{run.commit.slice(0, 7)}</code></h3>
                  <span className="site-badge">{run.failed.length} failed of {s.planned + m.planned}</span>
                </div>
                <p className="soft">
                  Sample: {s.task_successes}/{s.planned} passed ({s.needless_questions} needless questions, {s.constraint_violations} violations, median {fmtSeconds(s.median_latency_ms)}). Multi-turn: {m.task_successes}/{m.planned} passed ({m.constraint_violations} violations, median {fmtSeconds(m.median_latency_ms)}). Total cost: {fmtRupees(totalCost)}.
                </p>
                {run.failed.length > 0 && (
                  <div className="docs-table-wrap">
                    <table className="site-table">
                      <thead>
                        <tr>
                          <th scope="col">Case</th>
                          <th scope="col">Suite</th>
                          <th scope="col">Tools</th>
                          <th scope="col">Time</th>
                          <th scope="col">Cost</th>
                          <th scope="col">Reason / data conflict</th>
                        </tr>
                      </thead>
                      <tbody>
                        {run.failed.map((item) => (
                          <tr key={`${run.folder}-${item.suite}-${item.id}`}>
                            <td><b>{String(item.id)}</b></td>
                            <td>{item.suite}</td>
                            <td>{item.tool_calls}</td>
                            <td>{fmtSeconds(item.latency_ms)}</td>
                            <td>{fmtRupees(item.cost_inr)}</td>
                            <td>
                              {item.failure && <p>{item.failure}</p>}
                              {item.data_conflict && <p className="soft">Dataset conflict: {item.data_conflict}</p>}
                              {item.violations.length > 0 && <p className="site-hint">Violations: {item.violations.join('; ')}</p>}
                              {item.first_message && <p className="soft">Prompt: &ldquo;{item.first_message}&rdquo;</p>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </>
  );
}
