export type ToolStep = {
  id: string;
  tool: string;
  args: string;
  status: 'running' | 'ok' | 'refused';
  summary: string;
};

type ToolStepTraceProps = {
  steps: ToolStep[];
};

export function ToolStepTrace({ steps }: ToolStepTraceProps) {
  if (steps.length === 0) return null;

  return (
    <section aria-label="Tool calls" className="ledger-well p-[var(--space-md)]">
      <h2 className="font-sans text-base font-semibold text-[var(--color-ink)]">Tool steps</h2>
      <ol className="mt-[var(--space-sm)] flex flex-col gap-[var(--space-xs)] list-none p-0 m-0">
        {steps.map((step) => (
          <li
            key={step.id}
            className="flex flex-wrap items-baseline justify-between gap-x-[var(--space-md)] gap-y-[var(--space-2xs)] border-b border-[var(--color-rule)] pb-[var(--space-xs)] last:border-b-0 last:pb-0"
          >
            <div className="flex flex-wrap items-baseline gap-x-[var(--space-xs)] gap-y-[var(--space-3xs)] min-w-0">
              {step.status === 'ok' && (
                <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0 self-center text-[var(--color-ok)]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
              {step.status === 'refused' && (
                <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0 self-center text-[var(--color-error)]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
                </svg>
              )}
              {step.status === 'running' && (
                <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0 self-center text-[var(--color-muted)]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="10" cy="10" r="6" strokeDasharray="24 12" />
                </svg>
              )}
              <span className="mono-id text-sm font-semibold text-[var(--color-ink)]">{step.tool}</span>
              {step.args && (
                <span className="text-sm text-[var(--color-ink-2)]">{step.args}</span>
              )}
            </div>
            <span className="text-sm text-[var(--color-ink-2)]">{step.summary}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
