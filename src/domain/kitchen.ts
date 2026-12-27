import type { AskedRequest, KitchenRequest, OrderPromise } from '@/contract';
import { KITCHEN_SECONDS, STATUS_SECONDS } from '@/contract/policy';

type Answer = 'can_do' | 'cannot';
/** `simulated` is worked out when the order is placed and shown to nobody before its time. `answer` is what a person said on the screen of the kitchen. */
export type StoredRequest = AskedRequest & { dish_id: string; dish: string; simulated: Answer; answer?: Answer; answered_at?: string };
export type StoredKitchen = { requests: StoredRequest[]; /** Somebody opened the screen of the kitchen. */ opened_at?: string; /** The user wants it as it is. */ choice_at?: string };

export type KitchenNow = Pick<OrderPromise, 'waiting_for' | 'waiting_until' | 'choice'> & {
  requests: KitchenRequest[];
  /** Seconds that the order stands behind the clock, up to this moment. */
  waited: number;
  /** Somebody is waited for, or was until the order was cancelled: nothing was cooked. */
  holds: boolean;
  /** Nobody chose in time. */
  cancelled_at: Date | null;
};

/**
 * What the kitchen has answered at a moment. Nothing is written when the time passes: like the status, it all follows from the clock. An
 * answer before cooking would begin costs no time.
 */
export function kitchenAt(placedAt: Date, { requests, opened_at, choice_at }: StoredKitchen, now: Date): KitchenNow {
  const placed = placedAt.getTime();
  const cooks = placed + STATUS_SECONDS.preparing * 1000;
  const alone = placed + KITCHEN_SECONDS.simulated * 1000;
  const opened = opened_at === undefined ? Infinity : Date.parse(opened_at);
  /** Whoever opens the screen after the simulated kitchen has answered finds its answers. */
  const answersAt = opened < alone ? opened + KITCHEN_SECONDS.person * 1000 : alone;
  const told = requests.map((request) => {
    const byPerson = request.answer !== undefined && request.answered_at !== undefined;
    return { request, answer: byPerson ? request.answer! : request.simulated, by: byPerson ? 'kitchen_screen' as const : 'simulated_kitchen' as const, at: byPerson ? Date.parse(request.answered_at!) : answersAt };
  });
  const shown = told.map(({ request: { id, kind, text, dish_id, dish }, answer, by, at }): KitchenRequest => ({
    id, kind, text, dish_id, dish, ...(at <= now.getTime() ? { answer, answered_by: by, answered_at: new Date(at).toISOString() } : { answer: 'waiting', answered_by: null, answered_at: null }),
  }));
  const result = (waiting_for: KitchenNow['waiting_for'], until: number | null, free: number | null, cancelled: number | null = null): KitchenNow => ({
    requests: shown, waiting_for, waiting_until: until === null ? null : new Date(until).toISOString(),
    choice: choice_at === undefined ? null : { chose: 'cook_as_it_is', at: choice_at },
    waited: Math.max(0, Math.round(((cancelled ?? free ?? now.getTime()) - cooks) / 1000)), holds: free === null, cancelled_at: cancelled === null ? null : new Date(cancelled),
  });
  const last = Math.max(placed, ...told.map(({ at }) => at));
  if (last > now.getTime()) return result('kitchen', answersAt, null);
  if (told.every(({ answer }) => answer === 'can_do')) return result(null, null, last);
  if (choice_at !== undefined) return result(null, null, Date.parse(choice_at));
  const ends = last + KITCHEN_SECONDS.choice * 1000;
  return ends <= now.getTime() ? result(null, null, null, ends) : result('you', ends, null);
}

/** Waiting time as the page shows it: the clock runs faster than real life, and `eta_minutes` stands for the whole of it. */
export const waitedMinutes = (seconds: number, eta_minutes: number) => Math.round(seconds * eta_minutes / STATUS_SECONDS.delivered);
