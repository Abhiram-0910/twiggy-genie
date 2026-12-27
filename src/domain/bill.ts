import type { AskedRequest, Dish, FriendRules, PersonBill } from '@/contract';
import { toLine } from './receipt';

/** Who eats a line. Without one it is the host. It holds no name and no free text, because it ends in tool results. */
export type Eater = Pick<FriendRules, 'diet' | 'allergens'> & { label: string; number: number; named_unlabelled: boolean };
export type CartLine = { dish: Dish; quantity: number; friend?: Eater | null; /** Wishes to the kitchen. */ requests?: AskedRequest[] | null };
export type Friend = FriendRules & { number: number; name: string };

export const labelOf = (number: number) => (number === 0 ? 'Host' : `Friend ${number}`);

/** The one bill split by person, the host first. Everybody is in it, also who has nothing yet. */
export function billOf(lines: CartLine[], friends: Pick<Friend, 'number' | 'name'>[]): PersonBill[] {
  return [{ number: 0, name: null }, ...friends].map(({ number, name }) => {
    const own = lines.filter((line) => (line.friend?.number ?? 0) === number).map(({ dish, quantity, requests }) => toLine(dish, quantity, undefined, requests));
    return { number, label: labelOf(number), name, lines: own, total: own.reduce((sum, line) => sum + line.line_total, 0) };
  });
}
