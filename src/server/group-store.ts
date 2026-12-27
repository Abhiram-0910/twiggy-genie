import { and, asc, eq, gt } from 'drizzle-orm';
import type { Restaurant } from '@/contract';
import type { Db } from '@/db/client';
import { dish, groupCart, groupFriend, groupItem, restaurant } from '@/db/schema';
import { type CartLine, type Eater, type Friend, labelOf } from '@/domain/bill';

export type OpenGroup = {
  restaurant: Restaurant;
  expires_at: Date;
  friends: Friend[];
  /** The dishes of the friends. A line knows its eater by label only, never by name. */
  lines: CartLine[];
};

const toEater = ({ number, diet, allergens, unlabelled_allergies }: Friend): Eater => ({
  number, label: labelOf(number), diet, allergens, named_unlabelled: unlabelled_allergies.length > 0,
});

/** The group order of this host with everything the friends added. It is there until the order is placed or the host ends it. */
export async function readGroup(tx: Db, hostId: string): Promise<OpenGroup | null> {
  const [group] = await tx.select({ expires_at: groupCart.expires_at, restaurant }).from(groupCart)
    .innerJoin(restaurant, eq(restaurant.id, groupCart.restaurant_id)).where(eq(groupCart.user_id, hostId));
  if (!group) return null;
  const friends = await tx.select().from(groupFriend).where(eq(groupFriend.user_id, hostId)).orderBy(asc(groupFriend.number));
  const items = await tx.select({ key_hash: groupItem.key_hash, dish, quantity: groupItem.quantity, requests: groupItem.requests }).from(groupItem)
    .innerJoin(groupFriend, eq(groupFriend.key_hash, groupItem.key_hash))
    .innerJoin(dish, eq(dish.id, groupItem.dish_id)).where(eq(groupFriend.user_id, hostId)).orderBy(asc(dish.id));
  return {
    ...group,
    friends: friends.map(({ number, name, diet, allergens, unlabelled_allergies }) => ({ number, name, diet, allergens, unlabelled_allergies })),
    lines: friends.flatMap((friend) => items.filter((item) => item.key_hash === friend.key_hash)
      .map((item) => ({ dish: item.dish, quantity: item.quantity, requests: item.requests, friend: toEater(friend) }))),
  };
}

/** The group a link opens, or undefined when the link is unknown or its 2 hours are over. */
export async function groupOfLink(tx: Db, link_hash: string) {
  const [row] = await tx.select().from(groupCart).where(and(eq(groupCart.link_hash, link_hash), gt(groupCart.expires_at, new Date())));
  return row;
}

/** The friend a key belongs to. It ends together with the link. */
export async function friendOfKey(tx: Db, key_hash: string) {
  const [row] = await tx.select({ friend: groupFriend, group: groupCart }).from(groupFriend)
    .innerJoin(groupCart, eq(groupCart.user_id, groupFriend.user_id))
    .where(and(eq(groupFriend.key_hash, key_hash), gt(groupCart.expires_at, new Date())));
  return row;
}
