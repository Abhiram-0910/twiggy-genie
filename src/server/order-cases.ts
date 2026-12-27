import { randomUUID } from 'node:crypto';
import { and, asc, count, eq, gt, gte } from 'drizzle-orm';
import { type Case, type CaseInput, type PromisedOrder, caseInputSchema, receiptSchema, refuse } from '@/contract';
import { db, type Db } from '@/db/client';
import { confirmation, order, orderCase, user } from '@/db/schema';
import { FOOD_SAFETY, NO_SUPPORT_TEAM, putRight, type FrozenFacts } from '@/domain/put-right';
import { storeKitchenRecord } from './kitchen-record';
import { trackOrder } from './orders';
import { hashSecret } from './tokens';

const HOUR = 3_600_000;
const CASE_WINDOW = 24 * HOUR;
const REFUND_WINDOW = 30 * CASE_WINDOW;
const notFound = () => refuse('NOT_FOUND', 'This order or case could not be found.');

type Data = typeof orderCase.$inferSelect;

function publicCase(row: Data): Case {
  const { report, decision, disagreed_at } = row;
  const escalated = disagreed_at !== null;
  const handoff = decision.rule === 5 ? `${FOOD_SAFETY}\n${NO_SUPPORT_TEAM}` : NO_SUPPORT_TEAM;
  return {
    case_id: row.id, order_id: row.order_id, created_at: row.created_at.toISOString(),
    kind: report.kind, dish: report.dish ?? null, quantity: report.quantity ?? null, words: report.words ?? null,
    rule: decision.rule, evidence: decision.evidence, result: escalated ? 'with_a_person' : decision.result,
    amount: escalated ? 0 : decision.amount, says: escalated ? handoff : decision.says,
    disagreed_at: disagreed_at?.toISOString() ?? null,
  };
}

function caseReply(row: Data) {
  const result = publicCase(row);
  const handedOff = result.result === 'with_a_person' || result.rule === 5;
  return {
    ok: true as const,
    case: result,
    ...(handedOff && { file: { ...row.facts, report: row.report, first_decision: row.decision.says, notice: NO_SUPPORT_TEAM } }),
  };
}

function findOrder(tx: Db, userId: string, orderId: string) {
  return tx.select().from(order).where(and(eq(order.user_id, userId), eq(order.id, orderId))).limit(1);
}

function casesOf(tx: Db, userId: string, orderId: string) {
  return tx.select().from(orderCase).where(and(eq(orderCase.user_id, userId), eq(orderCase.order_id, orderId)))
    .orderBy(asc(orderCase.created_at), asc(orderCase.id));
}

function reportKey(report: CaseInput) {
  return hashSecret(JSON.stringify([
    report.kind, report.dish?.normalize('NFC').trim().toLowerCase() ?? null, report.quantity ?? 1,
    report.request_id ?? null, report.words?.normalize('NFC').trim() ?? null,
  ]));
}

async function deliveredOrder(userId: string, orderId: string) {
  const tracked = await trackOrder(userId, orderId);
  if (!tracked.ok) return notFound();
  const progress: PromisedOrder = tracked;
  const deliveredAt = progress.status_history?.find(({ status }) => status === 'DELIVERED')?.reached_at;
  if (progress.status !== 'DELIVERED' || !deliveredAt) {
    return refuse('INVALID_INPUT', 'You can report a problem after the order clock shows it was delivered.');
  }
  return { ok: true as const, progress, deliveredAt };
}

async function frozenFacts(tx: Db, row: typeof order.$inferSelect, progress: PromisedOrder): Promise<FrozenFacts> {
  const [approved] = await tx.select({ at: confirmation.used_at }).from(confirmation)
    .where(and(eq(confirmation.id_hash, row.confirmation_hash), eq(confirmation.user_id, row.user_id)));
  const placedAt = row.placed_at.toISOString();
  return {
    receipt: receiptSchema.parse(row.receipt), placed_at: placedAt, approved_at: approved?.at?.toISOString() ?? placedAt,
    status_history: progress.status_history ?? [], kitchen_requests: progress.kitchen_requests ?? [], choice: progress.choice ?? null,
  };
}

/** The user's row serializes decisions across orders, including the 30-day refund threshold. */
export async function openOrderCase(userId: string, orderId: string, input: unknown) {
  const parsed = caseInputSchema.safeParse(input);
  if (!parsed.success) return refuse('INVALID_INPUT', 'Choose what happened and check the dish, quantity and report.');
  const report = parsed.data;
  const delivery = await deliveredOrder(userId, orderId);
  if (!delivery.ok) return delivery;
  return db.transaction(async (tx) => {
    await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for('update');
    const [row] = await findOrder(tx, userId, orderId).for('update');
    if (!row) return notFound();
    const prior = await casesOf(tx, userId, orderId);
    const key = reportKey(report);
    const existing = prior.find(({ report_key }) => report_key === key);
    if (existing) return caseReply(existing);
    const now = new Date();
    if (now.getTime() - Date.parse(delivery.deliveredAt) > CASE_WINDOW) {
      return refuse('INVALID_INPUT', 'A new case can be opened for 24 hours after delivery.');
    }
    const [recent] = await tx.select({ total: count() }).from(orderCase)
      .where(and(eq(orderCase.user_id, userId), gt(orderCase.refunded, 0), gte(orderCase.created_at, new Date(now.getTime() - REFUND_WINDOW))));
    const facts = await frozenFacts(tx, row, delivery.progress);
    const decision = putRight(facts, report, {
      portions: prior.flatMap((entry) => entry.decision.portions),
      refunded: prior.reduce((total, entry) => total + entry.refunded, 0),
      refundsRecently: recent?.total ?? 0,
    });
    if (decision.already_decided) {
      return refuse('INVALID_INPUT', 'A decision already covers one or more of those portions. You can choose I disagree on that decision.');
    }
    const [made] = await tx.insert(orderCase).values({
      id: `c_${randomUUID()}`, order_id: orderId, user_id: userId, created_at: now,
      report_key: key, report, decision, facts, refunded: decision.amount,
    }).returning();
    await storeKitchenRecord(tx, orderId, facts, [...prior.map((entry) => entry.decision), decision]);
    return caseReply(made!);
  });
}

export async function listOrderCases(userId: string, orderId: string) {
  const [row] = await findOrder(db, userId, orderId);
  if (!row) return notFound();
  return { ok: true as const, cases: (await casesOf(db, userId, orderId)).map(publicCase) };
}

async function findCase(tx: Db, userId: string, caseId: string, lock = false) {
  const query = tx.select().from(orderCase).where(and(eq(orderCase.id, caseId), eq(orderCase.user_id, userId))).limit(1);
  const [row] = await (lock ? query.for('update') : query);
  return row;
}

export async function readOrderCase(userId: string, caseId: string) {
  const row = await findCase(db, userId, caseId);
  return row ? caseReply(row) : notFound();
}

export async function disagreeWithOrderCase(userId: string, caseId: string) {
  return db.transaction(async (tx) => {
    const row = await findCase(tx, userId, caseId, true);
    if (!row) return notFound();
    if (row.disagreed_at) return caseReply(row);
    const [updated] = await tx.update(orderCase).set({ disagreed_at: new Date() })
      .where(and(eq(orderCase.id, caseId), eq(orderCase.user_id, userId))).returning();
    return caseReply(updated!);
  });
}

export async function recordDeliveredAsAsked(userId: string, orderId: string) {
  const delivery = await deliveredOrder(userId, orderId);
  if (!delivery.ok) return delivery;
  return db.transaction(async (tx) => {
    const [row] = await findOrder(tx, userId, orderId).for('update');
    if (!row) return notFound();
    const prior = await casesOf(tx, userId, orderId);
    const facts = await frozenFacts(tx, row, delivery.progress);
    await storeKitchenRecord(tx, orderId, facts, prior.map(({ decision }) => decision), true);
    return { ok: true as const };
  });
}
