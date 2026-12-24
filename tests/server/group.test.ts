import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { FriendGroup, JoinInput } from '@/contract';
import { db } from '@/db/client';
import { groupCart, groupFriend, groupItem, restaurant } from '@/db/schema';
import { addToCart, hearRules, updateCartItem, viewCart } from '@/server/cart';
import { catalog } from '@/server/catalog';
import { placeOrder, previewOrder } from '@/server/checkout';
import {
  endGroup, friendMenu, joinGroup, leaveGroup, lookAtLink, openGroup, removeFriend, setFriendItem, showFriend, showGroup,
} from '@/server/group';
import { billOfOrder, listOrders } from '@/server/orders';
import { hashSecret } from '@/server/tokens';
import { saveProfile } from '@/server/users';
import { code, must, newUser, pick, PROFILE } from './helpers';

// One open restaurant that has all we need: a veg dish without peanut, one with peanut, and one with meat.
const menuOf = (id: string) => catalog.dishes.filter((dish) => dish.restaurant_id === id);
const place = catalog.restaurants.find(({ id, is_open, city }) => is_open && city === 'Bengaluru'
  && menuOf(id).some((d) => d.veg_type === 'veg' && !d.allergens.includes('peanut'))
  && menuOf(id).some((d) => d.veg_type === 'veg' && d.allergens.includes('peanut'))
  && menuOf(id).some((d) => d.veg_type === 'nonveg' && !d.allergens.includes('peanut')))!;
const plain = menuOf(place.id).find((d) => d.veg_type === 'veg' && !d.allergens.includes('peanut'))!;
const peanut = menuOf(place.id).find((d) => d.veg_type === 'veg' && d.allergens.includes('peanut'))!;
const meat = menuOf(place.id).find((d) => d.veg_type === 'nonveg' && !d.allergens.includes('peanut'))!;
const elsewhere = pick((d, open, city) => open && city === 'Bengaluru' && d.restaurant_id !== place.id);

const add = (id: string, dish_id: string) => addToCart(id, { dish_id, quantity: 1, replace_cart: false });
const friend = (over: Partial<JoinInput> = {}): JoinInput => ({ name: 'Asha', diet: 'nonveg', allergens: [], ...over });
async function open(profile = {}) {
  const host = await newUser(profile);
  must(await add(host.id, plain.id));
  return { host: host.id, token: host.token, link: must(await openGroup(host.id)).link_token };
}
const join = async (link: string, over: Partial<JoinInput> = {}) => must(await joinGroup(link, friend(over))).friend_key;
const put = (key: string, dish_id: string, quantity = 1) => setFriendItem(key, { dish_id, quantity });
const preview = async (host: string) => must(await previewOrder(host, {}));

let host: string;
let link: string;
beforeEach(async () => { ({ host, link } = await open()); });

describe('each line is judged by the person who eats it', () => {
  it('lets a friend eat meat although the host is veg, and the receipt says whose diet it is', async () => {
    const veg = await open({ diet: 'veg' });
    must(await put(await join(veg.link), meat.id));
    const { receipt, confirmation_id } = await preview(veg.host);
    expect(receipt.checks.find(({ rule }) => rule === 'diet')).toMatchObject({ passed: true, says: expect.stringContaining('Host veg, Friend 1 nonveg') });
    expect(must(await placeOrder(veg.host, confirmation_id)).total).toBe(plain.price + meat.price);
  });

  it('holds the host to the price per dish that he named in the chat, and not a friend', async () => {
    const [cheap, dear] = [...menuOf(place.id)].filter((d) => !d.allergens.includes('peanut')).sort((a, b) => a.price - b.price).filter((_, i, all) => i === 0 || i === all.length - 1) as [typeof plain, typeof plain];
    expect(dear.price).toBeGreaterThan(cheap.price);
    must(await updateCartItem(host, { dish_id: plain.id, quantity: 0 }));
    must(await add(host, cheap.id));
    must(await hearRules(host, null, { max_price: cheap.price }));
    must(await put(await join(link), dear.id));
    must(await previewOrder(host, {}));
    expect(code(await add(host, dear.id))).toBe('OVER_LIMIT');
  });

  it('refuses the host a dish against the own rules, also with a friend who may eat it', async () => {
    const veg = await open({ diet: 'veg' });
    await join(veg.link);
    expect(code(await add(veg.host, meat.id))).toBe('DIET_CONFLICT');
  });

  it('refuses a friend a dish against the own diet and allergens, although the host may eat it', async () => {
    const key = await join(link, { diet: 'veg', allergens: ['peanuts'] });
    expect(code(await put(key, meat.id))).toBe('DIET_CONFLICT');
    expect(code(await put(key, peanut.id))).toBe('ALLERGEN_CONFLICT');
    must(await add(host, peanut.id));
    expect(must(await showFriend(key)).group.people[1]!.lines).toEqual([]);
    expect(must(await friendMenu(key)).dishes.find((d) => d.dish_id === meat.id)).toMatchObject({ allowed: false });
  });

  it('checks the rules of the friend again in preview and in place', async () => {
    const key = await join(link);
    must(await put(key, peanut.id));
    const { confirmation_id } = await preview(host);
    // Not possible through the app: it stands for any way in which a wrong line could get past the first check.
    await db.update(groupFriend).set({ allergens: ['peanut'] }).where(eq(groupFriend.key_hash, hashSecret(key)));
    expect(code(await placeOrder(host, confirmation_id))).toBe('ALLERGEN_CONFLICT');
    expect(code(await previewOrder(host, {}))).toBe('ALLERGEN_CONFLICT');
  });

  it('warns when the dish of one person holds what another avoids', async () => {
    must(await add(host, peanut.id));
    must(await put(await join(link, { allergens: ['peanut'] }), plain.id));
    expect((await preview(host)).receipt.not_known.join(' ')).toContain(`${peanut.name} (Host) lists what Friend 1 avoids`);
  });

  it('begins the note about the kitchen with the food, also for a friend', async () => {
    must(await add(host, plain.id));
    must(await put(await join(link, { allergens: ['peanut'] }), plain.id));
    expect((await preview(host)).receipt.not_known).toContain('Peanut: this kitchen also cooks with it. Friend 1 avoids it. The data says nothing about traces.');
  });
});

describe('only the host orders, and a change by a friend kills the yes', () => {
  it.each([
    ['join', async () => { await join(link); }],
    ['add', async (key: string) => { must(await put(key, plain.id, 3)); }],
    ['remove', async (key: string) => { must(await put(key, meat.id, 0)); }],
    ['leave', async (key: string) => { must(await leaveGroup(key)); }],
  ])('%s', async (_name, change) => {
    const key = await join(link);
    must(await put(key, meat.id));
    const { confirmation_id } = await preview(host);
    await change(key);
    expect(code(await placeOrder(host, confirmation_id))).toBe('CART_CHANGED');
    expect(must(await listOrders(host)).orders).toEqual([]);
  });

  it('asks a second time when the whole bill is over the budget of the host', async () => {
    const poor = await open({ budget: plain.price });
    must(await put(await join(poor.link), meat.id));
    expect(code(await placeOrder(poor.host, (await preview(poor.host)).confirmation_id))).toBe('SECOND_CONFIRMATION_NEEDED');
  });
});

describe('bill', () => {
  it('groups the lines by person, before and after the order, with names only there', async () => {
    const [a, b] = [await join(link, { name: 'Ravi' }), await join(link, { name: 'మీనా' })];
    must(await put(a, plain.id, 2));
    must(await put(b, meat.id));
    const people = [
      { number: 0, label: 'Host', name: null, total: plain.price },
      { number: 1, label: 'Friend 1', name: 'Ravi', total: plain.price * 2 },
      { number: 2, label: 'Friend 2', name: 'మీనా', total: meat.price },
    ];
    expect(must(await showGroup(host)).group).toMatchObject({ people, total: plain.price * 3 + meat.price });
    const { receipt, confirmation_id } = await preview(host);
    expect(receipt.items.map(({ name }) => name)).toEqual([plain.name, `${plain.name} (Friend 1)`, `${meat.name} (Friend 2)`]);
    const placed = must(await placeOrder(host, confirmation_id));
    expect(must(await billOfOrder(host, placed.order_id)).people).toMatchObject(people);
    expect(JSON.stringify([receipt, placed])).not.toMatch(/Ravi|మీనా/);
    expect(code(await billOfOrder((await newUser()).id, placed.order_id))).toBe('NOT_FOUND');
  });

  it('changes only the own dishes of the host', async () => {
    must(await put(await join(link), plain.id, 2));
    must(await updateCartItem(host, { dish_id: plain.id, quantity: 0 }));
    expect(must(await viewCart(host))).toMatchObject({ item_count: 2, restaurant: { restaurant_id: place.id } });
    expect(code(await updateCartItem(host, { dish_id: plain.id, quantity: 1 }))).toBe('NOT_FOUND');
  });
});

describe('link and key', () => {
  it('ends after 2 hours: nobody joins, sees or changes anything, and the host can still order', async () => {
    const key = await join(link);
    must(await put(key, meat.id));
    const { confirmation_id } = await preview(host);
    await db.update(groupCart).set({ expires_at: new Date(Date.now() - 1) }).where(eq(groupCart.user_id, host));
    const answers = [await lookAtLink(link), await joinGroup(link, friend()), await showFriend(key), await friendMenu(key), await put(key, plain.id), await leaveGroup(key)];
    expect(answers.map(code)).toEqual(Array(6).fill('NOT_FOUND'));
    expect(must(await placeOrder(host, confirmation_id)).total).toBe(plain.price + meat.price);
  });

  it('lasts 2 hours and is stored only as a hash', async () => {
    const [row] = await db.select().from(groupCart).where(eq(groupCart.user_id, host));
    expect(row!.expires_at.getTime() - Date.now()).toBeGreaterThan(119 * 60_000);
    expect(row!.expires_at.getTime() - Date.now()).toBeLessThanOrEqual(120 * 60_000);
    expect(JSON.stringify(row)).not.toContain(link);
    expect(row!.link_hash).toBe(hashSecret(link));
  });

  it('ends with the order', async () => {
    const key = await join(link);
    must(await put(key, meat.id));
    must(await placeOrder(host, (await preview(host)).confirmation_id));
    expect([await joinGroup(link, friend()), await showFriend(key), await put(key, meat.id)].map(code)).toEqual(Array(3).fill('NOT_FOUND'));
    expect(must(await viewCart(host)).items).toEqual([]);
    expect(await db.$count(groupItem, eq(groupItem.key_hash, hashSecret(key)))).toBe(0);
  });

  it('refuses forged tokens, a link used as a key, a key used as a link, and the hash itself', async () => {
    const key = await join(link);
    const forged = [`grp_${'A'.repeat(32)}`, hashSecret(link), key, `${link}x`, "' or 1=1 --"];
    for (const token of forged) expect(code(await joinGroup(token, friend())), token).toBe('NOT_FOUND');
    for (const token of [`frd_${'A'.repeat(32)}`, hashSecret(key), link]) expect(code(await put(token, plain.id)), token).toBe('NOT_FOUND');
    expect(must(await viewCart(host)).item_count).toBe(1);
  });

  it('gives a new link that replaces the old one and keeps the friends', async () => {
    const key = await join(link);
    const again = must(await openGroup(host)).link_token;
    expect(code(await lookAtLink(link))).toBe('NOT_FOUND');
    expect(must(await lookAtLink(again)).restaurant.name).toBe(place.name);
    expect(must(await showFriend(key)).group.you).toBe(1);
  });

  it('needs a dish in the cart, and the host can remove a friend or end the group', async () => {
    expect(code(await openGroup((await newUser()).id))).toBe('CART_EMPTY');
    const [a, b] = [await join(link), await join(link)];
    must(await put(a, meat.id));
    must(await put(b, plain.id));
    expect(must(await removeFriend(host, 1)).group.people.map(({ number }) => number)).toEqual([0, 2]);
    expect(code(await showFriend(a))).toBe('NOT_FOUND');
    expect(must(await joinGroup(link, friend())).group.you).toBe(3); // a number is never given twice
    must(await endGroup(host));
    expect(code(await showFriend(b))).toBe('NOT_FOUND');
    expect(must(await viewCart(host)).item_count).toBe(1);
    expect([await endGroup(host), await removeFriend(host, 1), await removeFriend(host, NaN)].map(code)).toEqual(Array(3).fill('NOT_FOUND'));
  });

  it('stops at 10 friends', async () => {
    for (let i = 0; i < 10; i += 1) await join(link);
    expect(code(await joinGroup(link, friend()))).toBe('INVALID_INPUT');
  });
});

describe('what a friend can reach', () => {
  it('shows this cart and nothing about the host', async () => {
    const address = { text: 'Secret Street 5', lat: 12.9, lng: 77.6 };
    const rich = await open({ address, budget: 4321, allergens: ['sesame', 'egg'] });
    const { group } = must(await showFriend(await join(rich.link)));
    expect(Object.keys(group).sort()).toEqual(['expires_at', 'people', 'restaurant', 'total', 'you', 'your_rules'] satisfies (keyof FriendGroup)[]);
    expect(Object.keys(group.people[0]!).sort()).toEqual(['label', 'lines', 'name', 'number', 'total']);
    expect(JSON.stringify(group)).not.toMatch(/Secret|4321|sesame|12\.9|77\.6|eta|budget|Test user/);
  });

  it('takes only dishes of this restaurant, and the host cannot leave it either', async () => {
    const key = await join(link);
    expect(code(await put(key, elsewhere.id))).toBe('OTHER_RESTAURANT_IN_CART');
    expect(code(await put(key, 'D9999'))).toBe('NOT_FOUND');
    expect(code(await addToCart(host, { dish_id: elsewhere.id, quantity: 1, replace_cart: true }))).toBe('OTHER_RESTAURANT_IN_CART');
  });

  it('refuses a dish when the restaurant has closed', async () => {
    const key = await join(link);
    await db.update(restaurant).set({ is_open: false }).where(eq(restaurant.id, place.id));
    try {
      expect(code(await put(key, plain.id))).toBe('RESTAURANT_CLOSED');
    } finally {
      await db.update(restaurant).set({ is_open: true }).where(eq(restaurant.id, place.id));
    }
  });
});

describe('at the same moment', () => {
  // PGlite has one connection, so these run one after another. The real race runs on Neon: npm run neon:check.
  it('keeps the changes of the host and of two friends', async () => {
    const [a, b] = [await join(link), await join(link)];
    const answers = await Promise.all([put(a, meat.id, 2), add(host, plain.id), put(b, plain.id, 3), put(a, plain.id), add(host, plain.id)]);
    expect(answers.map(code)).toEqual(Array(5).fill('ok'));
    expect(must(await showGroup(host)).group!.people.map(({ lines }) => lines.map((line) => [line.dish_id, line.quantity]).sort()))
      .toEqual([[[plain.id, 3]], [[meat.id, 2], [plain.id, 1]].sort(), [[plain.id, 3]]]);
  });

  it('lets either the order or the change of a friend win, never both', async () => {
    const key = await join(link);
    must(await put(key, plain.id));
    const { confirmation_id, receipt } = await preview(host);
    const [change, order] = await Promise.all([put(key, meat.id), placeOrder(host, confirmation_id)]);
    expect([code(change), code(order)]).toEqual(order.ok ? ['NOT_FOUND', 'ok'] : ['ok', 'CART_CHANGED']);
    if (order.ok) expect(order.total).toBe(receipt.total);
  });

  it('a saved profile of the host kills the yes in a group too', async () => {
    const { confirmation_id } = await preview(host);
    await saveProfile(host, PROFILE);
    expect(code(await placeOrder(host, confirmation_id))).toBe('CART_CHANGED');
  });
});
