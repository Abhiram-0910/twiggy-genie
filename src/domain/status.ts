import type { Progress } from '@/contract';

// Contract stub. Owner: Codex. Rules in docs/core-contract.md, section 5.
export function orderProgress(_placedAt: Date, _cancelledAt: Date | null, _now: Date): Progress {
  throw new Error('status.ts is not written yet');
}
