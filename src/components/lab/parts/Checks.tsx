import { cn } from 'cn';
import type { ReceiptCheck } from '@/contract';
import { CHECK_NAMES, shortCheck } from '@/components/lib/rule-words';
import type { LabView } from '../use-lab-view';

const RULES: ReceiptCheck['rule'][] = ['diet', 'allergens', 'open', 'total', 'eta'];

/** The five checks as rows. While a new bill is on its way the rows stay, without a result, so that nothing jumps. */
export function checkRows({ receipt }: LabView) {
  if (receipt) return receipt.checks.map((check) => ({ ...check, name: CHECK_NAMES[check.rule], short: shortCheck(check, receipt) }));
  return RULES.map((rule) => ({ rule, name: CHECK_NAMES[rule], short: 'Checking', passed: null, says: '', based_on: '' }));
}

/** Drawn like with a pen, one after another within 160 ms. */
export function Tick({ passed, index, className }: { passed: boolean | null; index: number; className?: string }) {
  if (passed === null) return <span className={cn('size-6 shrink-0 animate-pulse rounded-full bg-border', className)} role="img" aria-label="Checking" />;
  return (
    <svg
      viewBox="0 0 24 24" role="img" aria-label={passed ? 'Passed' : 'Not passed'}
      className={cn('size-6 shrink-0', passed ? 'text-ok' : 'text-destructive', className)}
      fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
    >
      <path
        d={passed ? 'M4 13l5 5L20 6' : 'M6 6l12 12M18 6L6 18'} pathLength={1} strokeDasharray="1"
        className="animate-tick" style={{ animationDelay: `${index * 40}ms` }}
      />
    </svg>
  );
}
