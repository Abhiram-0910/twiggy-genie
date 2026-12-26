import { ASK_AGAIN_ABOVE } from '@/contract/policy';
import type { ChatReceipt, Receipt } from '@/contract';
import { inDigits, numbersIn, sumsIn } from '@/agent/quantity';
import { DISHES } from '@/agent/sentences';

/** How long after the question a spoken yes still belongs to it. */
export const YES_MS = 20_000;

/** The bill that code gave to the voice to read. `read_at` is set by the server when the page reports that it was read to its end. */
export type Aloud = { receipt_id: string; text: string; read_at: number | null; /** Yeses that did not order. */ missed: number; /** The page reported another text than the bill: no yes to this bill orders by voice (D292). */ misread?: boolean };

/** Letters and digits only: the transcript of the live voice loses spaces, as in "2MasalaDosa" (26 Dec). */
const bare = (text: string) => inDigits(text).replace(/[^\p{L}\p{M}\p{N}]/gu, '');
const holds = (said: string, part: string) => new RegExp(`(?<!\\p{N})${bare(part)}`, 'u').test(said);

/**
 * The transcript holds every dish with its number, from three dishes on how many there are, the total, and at its end the question of the
 * code. After a question in between that question alone comes again, and from three dishes on it names only how many there are.
 * The transcript holds no number that the code did not write. Anything else counts as not read (D292), and then no spoken yes orders.
 */
export function readRight(said: string, { text }: Aloud, total: number, items: Pick<Receipt['items'][number], 'name' | 'quantity'>[] = []): boolean {
  const heard = bare(said);
  const count = items.reduce((sum, { quantity }) => sum + quantity, 0);
  return sumsIn(inDigits(said)).includes(total) && numbersIn(said).every((number) => numbersIn(text).includes(number))
    && items.every(({ name, quantity }) => holds(heard, `${quantity} ${name}`) || (items.length > 2 && !holds(bare(text), `${quantity} ${name}`)))
    && (items.length < 3 || Object.values(DISHES).some((dishes) => holds(heard, `${count} ${dishes}`)))
    && heard.endsWith(bare(text.split(/[.।] /).at(-1)!));
}

type Yes = { receipt: ChatReceipt; aloud: Aloud | undefined; budget: number | null; /** All of what was heard is a yes. */ clear: boolean; now: number };

/**
 * What a spoken yes to the open bill does. It orders only a total within the budget and the limit, read aloud right and to its end,
 * with a clear yes soon after. A bill that was read wrong waits for a tap. Otherwise the question comes once more, and then only a tap counts.
 */
export function voiceYes({ receipt: { receipt_id, receipt }, aloud, budget, clear, now }: Yes): 'order' | 'again' | 'tap' | 'misread' {
  if (receipt.second_question.needed || receipt.total > ASK_AGAIN_ABOVE || (budget !== null && receipt.total > budget)) return 'tap';
  if (aloud?.receipt_id === receipt_id && aloud.misread) return 'misread';
  const inTime = aloud?.receipt_id === receipt_id && aloud.read_at !== null && now - aloud.read_at <= YES_MS;
  if (clear && inTime) return 'order';
  return aloud?.missed ? 'tap' : 'again';
}
