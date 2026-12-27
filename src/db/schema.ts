import {
  boolean, doublePrecision, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex,
} from 'drizzle-orm/pg-core';
import type { ModelMessage } from 'ai';
import type { ChatState } from '@/agent/state';
import type { Allergen, AskedRequest, City, Diet, Dish, PersonBill, Point, Receipt, Restaurant } from '@/contract';
import type { StoredRules } from '@/domain/guard';
import type { StoredKitchen } from '@/domain/kitchen';
import { user } from './auth-schema';

export * from './auth-schema';
export * from './oauth-schema';
export * from './case-schema';

/** `destination` is only for the map of the owner, so it is not part of the published receipt. Orders from before 26 Dec 2026 have none. */
type StoredReceipt = Receipt & { destination?: Point };

const at = (name: string) => timestamp(name, { withTimezone: true });
const userId = () => text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' });

export const restaurant = pgTable('restaurant', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  city: text('city').$type<City>().notNull(),
  cuisine: text('cuisine').$type<Restaurant['cuisine']>().notNull(),
  description: text('description').notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  rating: doublePrecision('rating').notNull(),
  open_hours: text('open_hours').notNull(),
  is_open: boolean('is_open').notNull(),
  price_band: integer('price_band').notNull(),
});

export const dish = pgTable('dish', {
  id: text('id').primaryKey(),
  restaurant_id: text('restaurant_id').notNull().references(() => restaurant.id),
  name: text('name').notNull(),
  veg_type: text('veg_type').$type<Dish['veg_type']>().notNull(),
  jain_friendly: boolean('jain_friendly').notNull(),
  spice_level: integer('spice_level').notNull(),
  allergens: text('allergens').array().$type<Allergen[]>().notNull(),
  price: integer('price').notNull(),
  prep_minutes: integer('prep_minutes').notNull(),
  rating: doublePrecision('rating').notNull(),
}, (table) => [index('dish_restaurant_idx').on(table.restaurant_id)]);

export const profile = pgTable('profile', {
  user_id: userId().primaryKey(),
  city: text('city').$type<City>().notNull(),
  diet: text('diet').$type<Diet>().notNull(),
  allergens: text('allergens').array().$type<Allergen[]>().notNull(),
  unlabelled_allergies: text('unlabelled_allergies').array().notNull(),
  budget: integer('budget'),
  address: jsonb('address').$type<{ text: string; lat: number | null; lng: number | null }>(),
});

export const apiToken = pgTable('api_token', {
  token_hash: text('token_hash').primaryKey(),
  user_id: userId(),
  /** Keyed hash of the caller's address, only for test tokens, only to limit how many one address makes. */
  made_from: text('made_from'),
  created_at: at('created_at').defaultNow().notNull(),
  expires_at: at('expires_at').notNull(),
}, (table) => [
  index('api_token_user_idx').on(table.user_id),
  index('api_token_made_from_idx').on(table.made_from, table.created_at),
]);

/** One row per user. It is the lock for every cart change and for placing an order. */
export const cart = pgTable('cart', {
  user_id: userId().primaryKey(),
  version: integer('version').default(0).notNull(),
  /** Rules and price limit the user named for this order, on top of the profile. Null again when the cart is ordered or emptied. */
  asked_for: jsonb('asked_for').$type<StoredRules>(),
});

export const cartItem = pgTable('cart_item', {
  user_id: userId(),
  dish_id: text('dish_id').notNull().references(() => dish.id),
  quantity: integer('quantity').notNull(),
  /** Wishes to the kitchen for this dish. */
  requests: jsonb('requests').$type<AskedRequest[]>(),
}, (table) => [primaryKey({ columns: [table.user_id, table.dish_id] })]);

/** An open group order: at most one per host. It is deleted when the order is placed or the host ends it, with all below. */
export const groupCart = pgTable('group_cart', {
  user_id: userId().primaryKey(),
  /** The link token itself is returned once and stored nowhere. */
  link_hash: text('link_hash').notNull().unique(),
  restaurant_id: text('restaurant_id').notNull().references(() => restaurant.id),
  /** How many ever joined. It numbers the friends, so a number is never given twice. */
  joined: integer('joined').default(0).notNull(),
  expires_at: at('expires_at').notNull(),
});

/** A friend without an account. Name and unlabelled allergies are text of a stranger and must not reach the model. */
export const groupFriend = pgTable('group_friend', {
  key_hash: text('key_hash').primaryKey(),
  user_id: text('user_id').notNull().references(() => groupCart.user_id, { onDelete: 'cascade' }),
  number: integer('number').notNull(),
  name: text('name').notNull(),
  diet: text('diet').$type<Diet>().notNull(),
  allergens: text('allergens').array().$type<Allergen[]>().notNull(),
  unlabelled_allergies: text('unlabelled_allergies').array().notNull(),
}, (table) => [uniqueIndex('group_friend_number_idx').on(table.user_id, table.number)]);

/** Dishes of friends. Those of the host stay in cart_item. */
export const groupItem = pgTable('group_item', {
  key_hash: text('key_hash').notNull().references(() => groupFriend.key_hash, { onDelete: 'cascade' }),
  dish_id: text('dish_id').notNull().references(() => dish.id),
  quantity: integer('quantity').notNull(),
  requests: jsonb('requests').$type<AskedRequest[]>(),
}, (table) => [primaryKey({ columns: [table.key_hash, table.dish_id] })]);

export const confirmation = pgTable('confirmation', {
  id_hash: text('id_hash').primaryKey(),
  user_id: userId(),
  /** Hash of the cart version, dishes, quantities, prices and profile the user saw. */
  fingerprint: text('fingerprint').notNull(),
  max_total: doublePrecision('max_total'),
  max_eta_minutes: doublePrecision('max_eta_minutes'),
  /** 1 comes from preview_order, 2 from the second question. */
  stage: integer('stage').notNull(),
  expires_at: at('expires_at').notNull(),
  used_at: at('used_at'),
  order_id: text('order_id'),
}, (table) => [index('confirmation_user_idx').on(table.user_id)]);

export const order = pgTable('order', {
  id: text('id').primaryKey(),
  user_id: userId(),
  restaurant_id: text('restaurant_id').notNull().references(() => restaurant.id),
  /** Unique: even if all code above failed, one confirmation cannot give two orders. */
  confirmation_hash: text('confirmation_hash').notNull().unique(),
  /** The receipt of that moment with its lines and prices; later changes to a dish do not touch it. */
  receipt: jsonb('receipt').$type<StoredReceipt>().notNull(),
  /** Only for a group order: who had what, with the names of the friends. Never part of a tool result. */
  bill: jsonb('bill').$type<PersonBill[]>(),
  placed_at: at('placed_at').notNull(),
  cancelled_at: at('cancelled_at'),
  /** The wishes and what became of them. Null for an order without any: it runs by the clock alone. */
  kitchen: jsonb('kitchen').$type<StoredKitchen>(),
  /** Hash of the link that opens the screen of the kitchen. */
  kitchen_link: text('kitchen_link').unique(),
}, (table) => [index('order_user_idx').on(table.user_id, table.placed_at)]);

/** One row per mail, kept for a day, only to limit how many are sent. Both hashes are keyed: no address stands here. */
export const sentMail = pgTable('sent_mail', {
  id: text('id').primaryKey(),
  to_hash: text('to_hash').notNull(),
  made_from: text('made_from').notNull(),
  created_at: at('created_at').defaultNow().notNull(),
}, (table) => [index('sent_mail_created_idx').on(table.created_at)]);

/** One conversation with Genie. It is kept here because a history sent by a browser could be forged. */
export const chat = pgTable('chat', {
  id: text('id').primaryKey(),
  user_id: userId(),
  messages: jsonb('messages').$type<ModelMessage[]>().notNull(),
  /** The last receipt shown, the rules and limits named so far, and whether the last answer was a question. */
  state: jsonb('state').$type<ChatState>().notNull(),
  /** Set while an answer runs, so two tabs cannot mix their messages. Ends by itself if the server stops. */
  busy_until: at('busy_until'),
  updated_at: at('updated_at').defaultNow().notNull(),
}, (table) => [index('chat_user_idx').on(table.user_id)]);

/** One row per message, written before the model runs. It limits the messages of a user and shows what they cost. */
export const chatUsage = pgTable('chat_usage', {
  id: text('id').primaryKey(),
  user_id: userId(),
  chat_id: text('chat_id').notNull().references(() => chat.id, { onDelete: 'cascade' }),
  created_at: at('created_at').defaultNow().notNull(),
  model: text('model'),
  input_tokens: integer('input_tokens').default(0).notNull(),
  cached_tokens: integer('cached_tokens').default(0).notNull(),
  output_tokens: integer('output_tokens').default(0).notNull(),
  rupees: doublePrecision('rupees'),
  ms: integer('ms'),
}, (table) => [index('chat_usage_user_idx').on(table.user_id, table.created_at)]);
