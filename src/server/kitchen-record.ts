import { count, eq, sum } from 'drizzle-orm';
import { type KitchenRecord, KITCHEN_RECORD_FROM } from '@/contract';
import { db, type Db } from '@/db/client';
import { deliveryFeedback } from '@/db/schema';
import type { CaseDecision, FrozenFacts } from '@/domain/put-right';

export async function storeKitchenRecord(
  tx: Db, orderId: string, facts: FrozenFacts, decisions: CaseDecision[], everythingAsAsked = false,
) {
  const reports = decisions.filter(({ rule }) => rule === 1 || rule === 2 || rule === 3 || rule === 5);
  if (!reports.length && !everythingAsAsked) return;
  const dishes = facts.receipt.items.reduce((total, line) => total + line.quantity, 0);
  const safetyReported = reports.some(({ rule }) => rule === 5);
  const incorrect = reports.filter(({ rule }) => rule === 1 || rule === 2)
    .flatMap(({ portions }) => portions).reduce((total, portion) => total + portion.quantity, 0);
  const promised = facts.kitchen_requests.filter(({ answer }) => answer === 'can_do');
  const missed = new Set(reports.filter(({ rule }) => rule === 3).map(({ request_id }) => request_id));
  const score = {
    dishes, dishes_right: safetyReported ? 0 : Math.max(0, dishes - incorrect),
    requests: promised.length, requests_kept: promised.filter(({ id }) => !missed.has(id)).length,
  };
  await tx.insert(deliveryFeedback).values({
    order_id: orderId, restaurant_id: facts.receipt.restaurant.restaurant_id, ...score,
  }).onConflictDoUpdate({ target: deliveryFeedback.order_id, set: score });
}

export async function kitchenRecord(restaurantId: string): Promise<KitchenRecord | null> {
  const [record] = await db.select({
    answered_deliveries: count(),
    dishes: sum(deliveryFeedback.dishes).mapWith(Number),
    dishes_right: sum(deliveryFeedback.dishes_right).mapWith(Number),
    requests: sum(deliveryFeedback.requests).mapWith(Number),
    requests_kept: sum(deliveryFeedback.requests_kept).mapWith(Number),
  }).from(deliveryFeedback).where(eq(deliveryFeedback.restaurant_id, restaurantId));
  return record && record.answered_deliveries >= KITCHEN_RECORD_FROM ? { restaurant_id: restaurantId, ...record } : null;
}
