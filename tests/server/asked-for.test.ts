import { beforeEach, describe, expect, it } from 'vitest';
import { GET as searchRoute } from '@/app/api/restaurants/route';
import type { AskInput } from '@/contract';
import { addToCart, updateCartItem, viewCart } from '@/server/cart';
import { catalog, search } from '@/server/catalog';
import { placeOrder, previewOrder } from '@/server/checkout';
import { code, must, newUser, pick } from './helpers';

const inBengaluru = (open: boolean, city: string) => open && city === 'Bengaluru';
const peanut = pick((d, open, city) => inBengaluru(open, city) && d.allergens.includes('peanut'));
const fine = pick((d, open, city) => inBengaluru(open, city) && d.veg_type === 'veg' && !d.allergens.includes('peanut')
  && catalog.dishes.some((other) => other.restaurant_id === d.restaurant_id && other.allergens.includes('peanut')));
const peanutThere = catalog.dishes.find((d) => d.restaurant_id === fine.restaurant_id && d.allergens.includes('peanut'))!;
const meat = pick((d, open, city) => inBengaluru(open, city) && d.veg_type === 'nonveg' && !d.allergens.includes('peanut'));

let user: string;
beforeEach(async () => { user = (await newUser()).id; });
const add = (dish_id: string, ask: AskInput = {}) => addToCart(user, { dish_id, quantity: 1, replace_cart: false, ...ask });
const noPeanuts = { exclude_allergens: ['peanuts'] };

describe('rules named only in the conversation', () => {
  it('filter the search and are not stored by it', async () => {
    const base = { open_only: true, veg_only: false, limit: 20 };
    const all = must(await search(user, base));
    const less = must(await search(user, { ...base, ...noPeanuts, diet: 'veg' }));
    expect(less.fitting_dishes).toBeLessThan(all.fitting_dishes);
    expect(must(await search(user, base)).fitting_dishes).toBe(all.fitting_dishes);
    expect(must(await search(user, { ...base, exclude_allergens: ['fish'] })).not_known?.[0]).toMatch(/^Fish: not labelled/);
  });

  it('reach the web route as text', async () => {
    const { token } = await newUser();
    const ask = async (query: string) => (await (await searchRoute(
      new Request(`http://localhost/api/restaurants?${query}`, { headers: { authorization: `Bearer ${token}` } }), { params: Promise.resolve({}) },
    )).json()).fitting_dishes;
    expect(await ask('exclude_allergens=peanuts,milk&diet=jain')).toBeLessThan(await ask('open_only=true'));
  });

  it('refuse the dish, with an empty cart left as it was', async () => {
    expect(code(await add(peanut.id, noPeanuts))).toBe('ALLERGEN_CONFLICT');
    expect(code(await add(meat.id, { diet: 'veg' }))).toBe('DIET_CONFLICT');
    expect(must(await viewCart(user))).not.toHaveProperty('asked_for');
    expect(code(await add(peanut.id))).toBe('ok');
  });

  it('stay on the cart when later calls leave them out, and nothing loosens them', async () => {
    must(await add(fine.id, { ...noPeanuts, diet: 'veg' }));
    expect(code(await add(peanutThere.id))).toBe('ALLERGEN_CONFLICT');
    const cart = must(await add(fine.id, { diet: 'nonveg', exclude_allergens: [] }));
    expect(cart.asked_for).toEqual({ diet: 'veg', allergens: ['peanut'], unlabelled_allergies: [] });
  });

  it('are kept from a refused call when the cart has dishes', async () => {
    must(await add(fine.id));
    expect(code(await add(peanutThere.id, noPeanuts))).toBe('ALLERGEN_CONFLICT');
    expect(code(await add(peanutThere.id))).toBe('ALLERGEN_CONFLICT');
  });

  it('never loosen the profile', async () => {
    user = (await newUser({ diet: 'jain', allergens: ['peanut'] })).id;
    expect(code(await add(meat.id, { diet: 'nonveg' }))).toBe('DIET_CONFLICT');
    expect(code(await add(peanut.id, { exclude_allergens: ['milk'] }))).toBe('ALLERGEN_CONFLICT');
    const vegNotJain = pick((d, open, city) => inBengaluru(open, city) && d.veg_type === 'veg' && !d.jain_friendly && !d.allergens.includes('peanut'));
    expect(code(await add(vegNotJain.id, { diet: 'veg' }))).toBe('DIET_CONFLICT');
  });
});

describe('preview and place', () => {
  it('refuse a dish already in the cart, also when the next call leaves the rule out', async () => {
    must(await add(peanut.id));
    expect(code(await previewOrder(user, noPeanuts))).toBe('ALLERGEN_CONFLICT');
    expect(code(await previewOrder(user, {}))).toBe('ALLERGEN_CONFLICT');
  });

  it('cancel an older confirmation when a rule is added', async () => {
    must(await add(peanut.id));
    const { confirmation_id } = must(await previewOrder(user, {}));
    expect(code(await previewOrder(user, noPeanuts))).toBe('ALLERGEN_CONFLICT');
    expect(code(await placeOrder(user, confirmation_id))).not.toBe('ok');
    expect(must(await viewCart(user)).items).toHaveLength(1);
  });

  it('show the rules on the receipt, unlabelled foods as not labelled, and forget them after the order', async () => {
    must(await add(fine.id));
    const { receipt, confirmation_id } = must(await previewOrder(user, { diet: 'veg', exclude_allergens: ['peanuts', 'fish'] }));
    expect(receipt.asked_for).toEqual({ diet: 'veg', allergens: ['peanut'], unlabelled_allergies: ['fish'] });
    expect(receipt.not_known.join(' ')).toMatch(/Fish: not labelled/);
    expect(receipt.checks.find((check) => check.rule === 'allergens')?.says).toContain('Asked for in this order: no peanut');
    must(await placeOrder(user, confirmation_id));
    expect(must(await viewCart(user))).not.toHaveProperty('asked_for');
    expect(code(await add(peanut.id))).toBe('ok');
  });

  it('are forgotten when the last dish is removed', async () => {
    must(await add(fine.id, noPeanuts));
    expect(must(await updateCartItem(user, { dish_id: fine.id, quantity: 2 })).asked_for?.allergens).toEqual(['peanut']);
    expect(must(await updateCartItem(user, { dish_id: fine.id, quantity: 0 }))).not.toHaveProperty('asked_for');
    expect(code(await add(peanut.id))).toBe('ok');
  });
});
