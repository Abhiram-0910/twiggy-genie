import { ASK_AGAIN_ABOVE } from '@/contract/policy';
import type { ChatReceipt } from '@/contract';
import { sumsIn } from '@/agent/quantity';

/** How long after the question a spoken yes still belongs to it. */
export const YES_MS = 20_000;

/** The bill that code gave to the voice to read. `read_at` is set by the server when the page reports that it was read to its end. */
export type Aloud = { receipt_id: string; text: string; read_at: number | null; /** Yeses that did not order. */ missed: number };

/** The voice said the total and no sum that does not stand in the sentence of the code. */
export function readRight(said: string, { text }: Aloud, total: number): boolean {
  const sums = sumsIn(said);
  return sums.includes(total) && sums.every((sum) => sumsIn(text).includes(sum));
}

type Yes = { receipt: ChatReceipt; aloud: Aloud | undefined; budget: number | null; /** All of what was heard is a yes. */ clear: boolean; now: number };

/**
 * What a spoken yes to the open bill does. It orders only a total within the budget and the limit, read aloud right and to its end,
 * with a clear yes soon after. Otherwise the question comes once more, and then only a tap counts.
 */
export function voiceYes({ receipt: { receipt_id, receipt }, aloud, budget, clear, now }: Yes): 'order' | 'again' | 'tap' {
  if (receipt.second_question.needed || receipt.total > ASK_AGAIN_ABOVE || (budget !== null && receipt.total > budget)) return 'tap';
  const inTime = aloud?.receipt_id === receipt_id && aloud.read_at !== null && now - aloud.read_at <= YES_MS;
  if (clear && inTime) return 'order';
  return aloud?.missed ? 'tap' : 'again';
}
