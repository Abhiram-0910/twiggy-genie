import { index, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import type { CaseInput } from '@/contract';
import type { CaseDecision, FrozenFacts } from '@/domain/put-right';
import { user } from './auth-schema';
import { order, restaurant } from './schema';

const at = (name: string) => timestamp(name, { withTimezone: true });

export const orderCase = pgTable('order_case', {
  id: text('id').primaryKey(),
  order_id: text('order_id').notNull().references(() => order.id, { onDelete: 'cascade' }),
  user_id: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  report_key: text('report_key').notNull(),
  report: jsonb('report').$type<CaseInput>().notNull(),
  decision: jsonb('decision').$type<CaseDecision>().notNull(),
  // The record used at decision time, including the bill and the status times.
  facts: jsonb('facts').$type<FrozenFacts>().notNull(),
  refunded: integer('refunded').notNull(),
  created_at: at('created_at').notNull(),
  disagreed_at: at('disagreed_at'),
}, (table) => [
  uniqueIndex('order_case_report_idx').on(table.order_id, table.report_key),
  index('order_case_user_time_idx').on(table.user_id, table.created_at),
]);

/** One response per delivered order. Only aggregate counts leave this table. */
export const deliveryFeedback = pgTable('delivery_feedback', {
  order_id: text('order_id').primaryKey().references(() => order.id, { onDelete: 'cascade' }),
  restaurant_id: text('restaurant_id').notNull().references(() => restaurant.id),
  dishes: integer('dishes').notNull(),
  dishes_right: integer('dishes_right').notNull(),
  requests: integer('requests').notNull(),
  requests_kept: integer('requests_kept').notNull(),
}, (table) => [index('delivery_feedback_restaurant_idx').on(table.restaurant_id)]);
