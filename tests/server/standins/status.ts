import type { Progress } from '@/contract';

// Stand-in until status.ts is merged. Remove together with the vi.mock lines.
export function orderProgress(placedAt: Date, cancelledAt: Date | null, now: Date): Progress {
  if (cancelledAt) return { status: 'CANCELLED', next_status: null, seconds_to_next: null, can_cancel: false };
  const early = now.getTime() - placedAt.getTime() < 90_000;
  return { status: early ? 'PLACED' : 'DELIVERED', next_status: null, seconds_to_next: null, can_cancel: early };
}
