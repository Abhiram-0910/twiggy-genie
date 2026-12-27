import { eq } from 'drizzle-orm';
import { type Choice, type KitchenAnswer, type KitchenLink, type KitchenTicket, type Order, refuse, type Result } from '@/contract';
import { type Db, db } from '@/db/client';
import { order } from '@/db/schema';
import { cancelOrder, clockOf, findOrder, notFound, toOrder } from './orders';
import { hashSecret, newSecret } from './tokens';

/** The user decides about a "can't" of the kitchen. Saying the same twice changes nothing. */
export async function chooseForOrder(userId: string, orderId: string, choice: Choice): Promise<Result<{ order: Order }>> {
  if (choice === 'cancel') {
    const { ok, ...gone } = await cancelOrder(userId, orderId);
    return ok ? { ok, order: gone as Order } : { ok, ...gone } as Result<{ order: Order }>;
  }
  return db.transaction(async (tx) => {
    const [row] = await findOrder(tx, userId, orderId).for('update');
    if (!row) return notFound(orderId);
    const now = new Date();
    const { asked, cancelled } = clockOf(row, now);
    if (asked?.choice && !cancelled) return { ok: true as const, order: toOrder(row, now) };
    if (!row.kitchen || asked?.waiting_for !== 'you' || cancelled) return refuse('INVALID_INPUT', `Nothing waits for your answer here: the order is ${toOrder(row, now).status}.`, { order_id: row.id });
    const kitchen = { ...row.kitchen, choice_at: now.toISOString() };
    await tx.update(order).set({ kitchen }).where(eq(order.id, row.id));
    return { ok: true as const, order: toOrder({ ...row, kitchen }, now) };
  });
}

const OVER: Order['status'][] = ['DELIVERED', 'CANCELLED'];

/** A new link to the screen of the kitchen for this one order. The one before stops working. */
export async function openKitchen(userId: string, orderId: string): Promise<Result<KitchenLink>> {
  return db.transaction(async (tx) => {
    const [row] = await findOrder(tx, userId, orderId).for('update');
    if (!row) return notFound(orderId);
    const { status } = toOrder(row, new Date());
    if (OVER.includes(status)) return refuse('INVALID_INPUT', `The order is ${status}, so its kitchen has nothing to do any more.`, { order_id: row.id });
    const token = newSecret('kt');
    await tx.update(order).set({ kitchen_link: hashSecret(token) }).where(eq(order.id, row.id));
    return { ok: true as const, url: `/kitchen#${token}` };
  });
}

/** The same answer for a wrong, an old and a finished link. */
const LINK_ENDED = refuse('NOT_FOUND', 'This link of the kitchen is over, or it is not right. Open it again from the order.');

type Row = typeof order.$inferSelect;
/** No name, address, price or other order: this screen may stand in front of anybody. */
function ticketOf(row: Row, now: Date): Result<{ ticket: KitchenTicket }> {
  const { status, waiting_for = null, waiting_until = null, kitchen_requests = [] } = toOrder(row, now);
  if (status === 'DELIVERED' || status === 'CANCELLED') return LINK_ENDED;
  return {
    ok: true,
    ticket: {
      restaurant_name: row.receipt.restaurant.name, status, placed_at: row.placed_at.toISOString(), as_of: now.toISOString(), waiting_for, waiting_until,
      items: row.receipt.items.map(({ name, quantity }) => ({
        dish: name, quantity,
        kitchen_requests: kitchen_requests.filter(({ dish }) => dish === name).map(({ id, kind, text, answer, answered_by, answered_at }) => ({ id, kind, text, answer, answered_by, answered_at })),
      })),
    },
  };
}

async function atKitchen(token: string, change: (tx: Db, row: Row, now: Date) => Promise<Row | ReturnType<typeof refuse>>): Promise<Result<{ ticket: KitchenTicket }>> {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(order).where(eq(order.kitchen_link, hashSecret(token))).for('update');
    if (!row) return LINK_ENDED;
    const now = new Date();
    const still = ticketOf(row, now);
    if (!still.ok) return still;
    const changed = await change(tx, row, now);
    return 'refusal' in changed ? changed : ticketOf(changed, now);
  });
}

/** Whoever looks for the first time takes the answer over from the simulated kitchen, unless that has answered already. */
export const showKitchen = (token: string) => atKitchen(token, async (tx, row, now) => {
  if (!row.kitchen || row.kitchen.opened_at) return row;
  const kitchen = { ...row.kitchen, opened_at: now.toISOString() };
  await tx.update(order).set({ kitchen }).where(eq(order.id, row.id));
  return { ...row, kitchen };
});

/** The first answer to a request stays, whether a person or the clock gave it. */
export const answerAsKitchen = (token: string, { request_id, answer }: KitchenAnswer) => atKitchen(token, async (tx, row, now) => {
  const request = clockOf(row, now).asked?.requests.find(({ id }) => id === request_id);
  if (!row.kitchen || !request) return refuse('NOT_FOUND', 'There is no such request on this order.');
  if (request.answer !== 'waiting') return row;
  const kitchen = { ...row.kitchen, requests: row.kitchen.requests.map((one) => (one.id === request_id ? { ...one, answer, answered_at: now.toISOString() } : one)) };
  await tx.update(order).set({ kitchen }).where(eq(order.id, row.id));
  return { ...row, kitchen };
});
