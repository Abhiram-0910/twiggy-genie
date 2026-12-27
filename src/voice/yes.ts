import type { ChatReceipt, Receipt } from '@/contract';
import { inDigits, numbersIn, sumsIn } from '@/agent/quantity';
import { DISHES } from '@/agent/sentences';

/** How long after the question a bare spoken yes still belongs to it. */
export const YES_MS = 20_000;

/** The bill that code gave to the voice to read. `read_at` is set by the server when the page reports that it was read to its end. */
export type Aloud = { receipt_id: string; text: string; read_at: number | null; /** The page reported another text than the bill: no yes to this bill orders by voice (D292). */ misread?: boolean };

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

type Yes = {
  receipt: ChatReceipt & { second?: true }; aloud: Aloud | undefined; now: number;
  /** All of what was heard is a yes, and it names the order itself: "place the order". */
  clear: boolean; phrase: boolean;
  /** This bill stood on his screen when he spoke. */
  seen: boolean;
  /** The live voice reads the answers aloud. The microphone of the browser does not. */
  live: boolean;
};

/**
 * What a spoken yes to the open bill does (D326). "Place the order" needs only the bill on the screen. A bare yes needs a bill that was read
 * aloud right and to its end, soon before it; otherwise the question comes once more. The second question above the budget or 2,000 rupees
 * takes only the phrase. A bill that was read wrong waits for a tap. `words`: he is told what to say, because nothing was read aloud.
 */
export function voiceYes({ receipt: { receipt_id, second }, aloud, clear, phrase, seen, live, now }: Yes): 'order' | 'again' | 'second' | 'misread' | 'words' {
  const own = aloud?.receipt_id === receipt_id ? aloud : undefined;
  if (own?.misread) return 'misread';
  const wasRead = own != null && own.read_at !== null && now - own.read_at <= YES_MS;
  if (phrase && seen) return 'order';
  if (second) return 'second';
  if (clear && wasRead && seen) return 'order';
  return live || phrase ? 'again' : 'words';
}
