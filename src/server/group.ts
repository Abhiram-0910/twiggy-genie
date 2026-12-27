import { and, eq, sql } from 'drizzle-orm';
import {
  type FriendGroup, type FriendItemInput, GROUP_HOURS, type HostGroup, type JoinInput, MAX_FRIENDS, type Menu, refuse, type RestaurantCard, type Result,
} from '@/contract';
import { type Db, db } from '@/db/client';
import { groupCart, groupFriend, groupItem } from '@/db/schema';
import { billOf } from '@/domain/bill';
import { joinRules, parseAllergies } from '@/domain/guard';
import { type CartContent, findDish, lockCart, raiseVersion, readCart, refuseClosed, refuseDish } from './cart';
import { catalog, menuFor, toRestaurantCard } from './catalog';
import { friendOfKey, groupOfLink, type OpenGroup } from './group-store';
import { askKitchen } from './requests';
import { hashSecret, newSecret } from './tokens';

const NO_GROUP = refuse('NOT_FOUND', 'You have no open group order.');
/** The same answer for a wrong, an expired and an ended link, so that guessing teaches nothing. */
const LINK_ENDED = refuse('NOT_FOUND', 'This group order is over, or the link is not right. Ask the person who sent it.');

type Open = CartContent & { group: OpenGroup };
const isOpen = (content: CartContent): content is Open => content.group !== null;

const shared = ({ group, lines }: Open) => ({
  restaurant: toRestaurantCard(group.restaurant), expires_at: group.expires_at.toISOString(),
  people: billOf(lines, group.friends), total: lines.reduce((sum, { dish, quantity }) => sum + dish.price * quantity, 0),
});
const rulesOf = ({ friends }: OpenGroup, number: number) => {
  const friend = friends.find((row) => row.number === number);
  return friend ? { diet: friend.diet, allergens: friend.allergens, unlabelled_allergies: friend.unlabelled_allergies } : null;
};
function forHost(content: Open): HostGroup {
  const { people, ...rest } = shared(content);
  return { ...rest, people: people.map((person) => ({ ...person, rules: rulesOf(content.group, person.number) })) };
}
/** Fields are named one by one: whatever is added for the host later does not reach a friend by itself. */
function forFriend(content: Open, number: number): FriendGroup {
  const { restaurant, people, total, expires_at } = shared(content);
  return { restaurant, people, total, expires_at, you: number, your_rules: rulesOf(content.group, number)! };
}

// The host

export async function showGroup(hostId: string): Promise<Result<{ group: HostGroup | null }>> {
  const content = await readCart(db, hostId);
  return { ok: true, group: isOpen(content) ? forHost(content) : null };
}

/** Opens a group order for the cart, or gives an open one a new link. The old link stops working, the friends stay. */
export async function openGroup(hostId: string): Promise<Result<{ link_token: string; group: HostGroup }>> {
  return db.transaction(async (tx) => {
    await lockCart(tx, hostId);
    const before = await readCart(tx, hostId);
    const restaurant_id = before.group?.restaurant.id ?? before.restaurant?.id;
    if (!restaurant_id) return refuse('CART_EMPTY', 'Add a dish first. The link is for the restaurant in your cart.');
    const link_token = newSecret('grp');
    const link = { link_hash: hashSecret(link_token), expires_at: new Date(Date.now() + GROUP_HOURS * 60 * 60_000) };
    await tx.insert(groupCart).values({ user_id: hostId, restaurant_id, ...link })
      .onConflictDoUpdate({ target: groupCart.user_id, set: link });
    return { ok: true as const, link_token, group: forHost(await readCart(tx, hostId) as Open) };
  });
}

export async function endGroup(hostId: string): Promise<Result<{ group: null }>> {
  return db.transaction(async (tx) => {
    await lockCart(tx, hostId);
    const gone = await tx.delete(groupCart).where(eq(groupCart.user_id, hostId)).returning({ id: groupCart.user_id });
    if (!gone.length) return NO_GROUP;
    await afterChange(tx, hostId);
    return { ok: true as const, group: null };
  });
}

export async function removeFriend(hostId: string, number: number): Promise<Result<{ group: HostGroup }>> {
  return db.transaction(async (tx) => {
    await lockCart(tx, hostId);
    const friend = and(eq(groupFriend.user_id, hostId), eq(groupFriend.number, number));
    const gone = Number.isInteger(number) && Math.abs(number) < 1e6 ? await tx.delete(groupFriend).where(friend).returning({ number: groupFriend.number }) : [];
    if (!gone.length) return refuse('NOT_FOUND', 'There is no such friend in your group order.');
    return { ok: true as const, group: forHost(await afterChange(tx, hostId) as Open) };
  });
}

/** Kills every older confirmation id of the host. When the last dish is gone, the rules asked for in this order go too, and only an unanswered question about a food stays. */
async function afterChange(tx: Db, hostId: string): Promise<CartContent> {
  const content = await readCart(tx, hostId);
  await raiseVersion(tx, hostId, content.lines.length ? undefined : joinRules(null, null, content.open));
  return content;
}

// The friends. They have no account: the link lets them in, and an own key lets them change their own dishes only.

export async function lookAtLink(link: string): Promise<Result<{ restaurant: RestaurantCard; expires_at: string }>> {
  const group = await groupOfLink(db, hashSecret(link));
  const restaurant = catalog.restaurants.find(({ id }) => id === group?.restaurant_id);
  return group && restaurant ? { ok: true, restaurant: toRestaurantCard(restaurant), expires_at: group.expires_at.toISOString() } : LINK_ENDED;
}

export async function joinGroup(link: string, { name, diet, allergens }: JoinInput): Promise<Result<{ friend_key: string; group: FriendGroup }>> {
  const link_hash = hashSecret(link);
  const hostId = (await groupOfLink(db, link_hash))?.user_id;
  if (!hostId) return LINK_ENDED;
  return db.transaction(async (tx) => {
    await lockCart(tx, hostId);
    // Looked up again under the lock: the host may have ordered while this call waited.
    if (!await groupOfLink(tx, link_hash)) return LINK_ENDED;
    if ((await tx.$count(groupFriend, eq(groupFriend.user_id, hostId))) >= MAX_FRIENDS) {
      return refuse('INVALID_INPUT', `At most ${MAX_FRIENDS} friends can join one group order.`);
    }
    const [group] = await tx.update(groupCart).set({ joined: sql`${groupCart.joined} + 1` }).where(eq(groupCart.user_id, hostId)).returning();
    const friend_key = newSecret('frd');
    await tx.insert(groupFriend).values({
      key_hash: hashSecret(friend_key), user_id: hostId, number: group!.joined, name, diet, ...parseAllergies(allergens),
    });
    return { ok: true as const, friend_key, group: forFriend(await afterChange(tx, hostId) as Open, group!.joined) };
  });
}

type Found = NonNullable<Awaited<ReturnType<typeof friendOfKey>>>;

/** One change by a friend, under the lock of the host's cart, so it happens wholly before or wholly after an order. */
async function asFriend<T extends object>(
  key: string, change: (tx: Db, found: Found) => Promise<ReturnType<typeof refuse> | undefined>, answer: (content: CartContent, found: Found) => T,
): Promise<Result<T>> {
  const key_hash = hashSecret(key);
  const hostId = (await friendOfKey(db, key_hash))?.group.user_id;
  if (!hostId) return LINK_ENDED;
  return db.transaction(async (tx) => {
    await lockCart(tx, hostId);
    const found = await friendOfKey(tx, key_hash);
    if (!found) return LINK_ENDED;
    const refused = await change(tx, found);
    if (refused) return refused;
    return { ok: true as const, ...answer(await afterChange(tx, hostId), found) };
  });
}

export async function showFriend(key: string): Promise<Result<{ group: FriendGroup }>> {
  const found = await friendOfKey(db, hashSecret(key));
  const content = found && await readCart(db, found.group.user_id);
  // The order may be placed between the two reads.
  const stillIn = content && isOpen(content) && content.group.friends.some(({ number }) => number === found.friend.number);
  return stillIn ? { ok: true, group: forFriend(content, found.friend.number) } : LINK_ENDED;
}

export async function friendMenu(key: string): Promise<Result<Menu>> {
  const found = await friendOfKey(db, hashSecret(key));
  return found ? menuFor(found.friend, found.group.restaurant_id) : LINK_ENDED;
}

export async function setFriendItem(key: string, { dish_id, quantity, kitchen_requests }: FriendItemInput): Promise<Result<{ group: FriendGroup }>> {
  const wanted = await findDish(dish_id);
  return asFriend(key, async (tx, { friend, group }) => {
    if (quantity === 0) {
      await tx.delete(groupItem).where(and(eq(groupItem.key_hash, friend.key_hash), eq(groupItem.dish_id, dish_id)));
      return undefined;
    }
    if (!wanted) return refuse('NOT_FOUND', `There is no dish ${dish_id}.`);
    if (wanted.restaurant.id !== group.restaurant_id) {
      return refuse('OTHER_RESTAURANT_IN_CART', 'A group order comes from one restaurant. Choose a dish from its menu.', { dish_ids: [dish_id] });
    }
    const refused = refuseDish(friend, wanted.dish) ?? refuseClosed(wanted.restaurant, dish_id);
    if (refused) return refused;
    const [line] = await tx.select({ requests: groupItem.requests }).from(groupItem).where(and(eq(groupItem.key_hash, friend.key_hash), eq(groupItem.dish_id, dish_id)));
    const wishes = askKitchen(kitchen_requests, friend, dish_id, line?.requests, true);
    if (!wishes.ok) return wishes;
    await tx.insert(groupItem).values({ key_hash: friend.key_hash, dish_id, quantity, requests: wishes.requests })
      .onConflictDoUpdate({ target: [groupItem.key_hash, groupItem.dish_id], set: { quantity, requests: wishes.requests } });
    return undefined;
  }, (content, { friend }) => ({ group: forFriend(content as Open, friend.number) }));
}

export const leaveGroup = (key: string): Promise<Result<object>> => asFriend(key, async (tx, { friend }) => {
  await tx.delete(groupFriend).where(eq(groupFriend.key_hash, friend.key_hash));
  return undefined;
}, () => ({}));
