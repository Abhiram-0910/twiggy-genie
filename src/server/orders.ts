import { and, desc, eq } from 'drizzle-orm';
import { type Order, type PersonBill, refuse, type Result, type Track } from '@/contract';
import { ORDER_HISTORY_LIMIT } from '@/contract/policy';
import { type Db, db } from '@/db/client';
import { order } from '@/db/schema';
import { kitchenAt, waitedMinutes } from '@/domain/kitchen';
import { orderProgress, orderStatusHistory } from '@/domain/status';
import { trackAt } from '@/domain/track';
import { catalog } from './catalog';
import { homeUrl } from './home-url';

type OrderRow = Pick<typeof order.$inferSelect, 'id' | 'receipt' | 'placed_at' | 'cancelled_at' | 'kitchen'>;

/** What the clock says at a moment. Only an order with wishes to the kitchen can wait, or end because nobody chose. */
export function clockOf({ placed_at, cancelled_at, kitchen }: Omit<OrderRow, 'id' | 'receipt'>, now: Date) {
  const asked = kitchen && kitchenAt(placed_at, kitchen, cancelled_at ?? now);
  return { asked, cancelled: cancelled_at ?? asked?.cancelled_at ?? null, wait: asked ? { seconds: asked.waited, holds: asked.holds } : undefined };
}

/** The status is never stored: it follows from the time since placing. */
export function toOrder(row: OrderRow, now: Date): Order {
  const { restaurant, items, total, delivery } = row.receipt;
  const { asked, cancelled, wait } = clockOf(row, now);
  return {
    order_id: row.id,
    placed_at: row.placed_at.toISOString(),
    ...orderProgress(row.placed_at, cancelled, now, wait),
    status_history: orderStatusHistory(row.placed_at, cancelled, now, wait),
    restaurant: { restaurant_id: restaurant.restaurant_id, name: restaurant.name },
    items: items.map(({ dish_id, name, quantity, unit_price }) => ({ dish_id, name, quantity, unit_price })),
    total, eta_minutes: delivery.eta_minutes, address: delivery.address, simulated: true,
    ...(asked && { kitchen_requests: asked.requests, waiting_for: cancelled ? null : asked.waiting_for, waiting_until: cancelled ? null : asked.waiting_until, waited_minutes: waitedMinutes(asked.waited, delivery.eta_minutes), choice: asked.choice }),
  };
}

/** Without an id: the newest order. An order of somebody else looks exactly like one that does not exist. */
export function findOrder(tx: Db, userId: string, orderId?: string) {
  const mine = eq(order.user_id, userId);
  return tx.select().from(order).where(orderId ? and(mine, eq(order.id, orderId)) : mine)
    .orderBy(desc(order.placed_at)).limit(1);
}

export const notFound = (orderId?: string) => refuse('NOT_FOUND', orderId ? `You have no order ${orderId}.` : 'You have no order yet.');

export async function trackOrder(userId: string, orderId?: string): Promise<Result<Order>> {
  const [row] = await findOrder(db, userId, orderId);
  return row ? { ok: true, ...toOrder(row, new Date()), help_url: `${homeUrl()}/orders#${row.id}` } : notFound(orderId);
}

/** Who had what in a group order, with names. Only for the page of the host: no tool returns this. */
export async function billOfOrder(userId: string, orderId: string): Promise<Result<{ people: PersonBill[] }>> {
  const [row] = await findOrder(db, userId, orderId);
  return row ? { ok: true, people: row.bill ?? [] } : notFound(orderId);
}

/** Where the food is. Only for the pages of the owner: no tool returns coordinates. */
export async function wayOfOrder(userId: string, orderId: string): Promise<Result<{ track: Track }>> {
  const [row] = await findOrder(db, userId, orderId);
  if (!row) return notFound(orderId);
  const { restaurant, delivery, destination } = row.receipt;
  const kitchen = catalog.restaurants.find(({ id }) => id === row.restaurant_id);
  const places = kitchen && destination ? { kitchen: { lat: kitchen.lat, lng: kitchen.lng }, destination } : null;
  const now = new Date();
  const { cancelled, wait } = clockOf(row, now);
  const track = trackAt({
    order_id: row.id, placed_at: row.placed_at.toISOString(), cancelled_at: cancelled?.toISOString() ?? null, wait,
    kitchen_name: restaurant.name, city: restaurant.city, places, ...delivery,
  }, now);
  return { ok: true, track };
}

export async function listOrders(userId: string): Promise<Result<{ orders: Order[] }>> {
  const rows = await db.select().from(order).where(eq(order.user_id, userId)).orderBy(desc(order.placed_at)).limit(ORDER_HISTORY_LIMIT);
  const now = new Date();
  return { ok: true, orders: rows.map((row) => toOrder(row, now)) };
}

export async function cancelOrder(userId: string, orderId?: string): Promise<Result<Order>> {
  return db.transaction(async (tx) => {
    const [row] = await findOrder(tx, userId, orderId).for('update');
    if (!row) return notFound(orderId);
    const now = new Date();
    const { can_cancel, status } = toOrder(row, now);
    if (!can_cancel) return refuse('CANNOT_CANCEL', `The order is ${status} and can no longer be cancelled.`, { order_id: row.id });
    await tx.update(order).set({ cancelled_at: now }).where(eq(order.id, row.id));
    return { ok: true as const, ...toOrder({ ...row, cancelled_at: now }, now) };
  });
}
