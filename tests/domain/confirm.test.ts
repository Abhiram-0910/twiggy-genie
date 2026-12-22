import { describe, expect, it } from 'vitest';
import type { Profile } from '@/contract';
import { decide, fingerprint, type Previewed, secondQuestion, type StoredConfirmation } from '@/domain/confirm';

const profile: Profile = { city: 'Pune', diet: 'veg', allergens: ['soy', 'egg'], unlabelled_allergies: [], budget: null, address: null };
const previewed: Previewed = { cartVersion: 3, lines: [{ dish_id: 'D0001', quantity: 2, unit_price: 100 }], profile };
const now = new Date('2026-12-23T10:00:00Z');
const print = fingerprint(previewed);
const stored = (over: Partial<StoredConfirmation> = {}): StoredConfirmation => ({
  fingerprint: print, max_total: null, stage: 1, expires_at: new Date('2026-12-23T10:10:00Z'), used_at: null, order_id: null, ...over,
});
const current = { fingerprint: print, total: 200, budget: null, now };
const codeOf = (result: ReturnType<typeof decide>) => (result.ok ? result.action : result.refusal.code);

describe('fingerprint', () => {
  it('does not depend on the order of lines or allergens', () => {
    const other = { dish_id: 'D0002', quantity: 1, unit_price: 50 };
    const a = fingerprint({ ...previewed, lines: [...previewed.lines, other] });
    const b = fingerprint({ ...previewed, lines: [other, ...previewed.lines], profile: { ...profile, allergens: ['egg', 'soy'] } });
    expect(a).toBe(b);
  });

  it.each([
    ['cart version', { ...previewed, cartVersion: 4 }],
    ['quantity', { ...previewed, lines: [{ dish_id: 'D0001', quantity: 3, unit_price: 100 }] }],
    ['price', { ...previewed, lines: [{ dish_id: 'D0001', quantity: 2, unit_price: 101 }] }],
    ['allergens', { ...previewed, profile: { ...profile, allergens: ['soy' as const] } }],
    ['diet', { ...previewed, profile: { ...profile, diet: 'jain' as const } }],
    ['address', { ...previewed, profile: { ...profile, address: { text: 'Home', lat: 1, lng: 1 } } }],
  ])('changes with the %s', (_name, changed) => {
    expect(fingerprint(changed)).not.toBe(print);
  });
});

describe('second question', () => {
  it.each([
    [2000, null, false], [2001, null, true], [500, 500, false], [501, 500, true], [2500, 3000, true],
  ])('total %i with budget %s: %s', (total, budget, needed) => {
    expect(secondQuestion(total, budget).needed).toBe(needed);
  });

  it('gives both reasons when both apply', () => {
    expect(secondQuestion(2500, 500).reasons).toHaveLength(2);
  });
});

describe('decide', () => {
  it('orders with a fresh, matching confirmation', () => {
    expect(codeOf(decide(stored(), current))).toBe('order');
  });

  it.each([
    ['CONFIRMATION_INVALID', undefined, {}],
    ['CONFIRMATION_EXPIRED', stored({ expires_at: now }), {}],
    ['CONFIRMATION_USED', stored({ used_at: now, order_id: 'ord_1' }), {}],
    ['CART_CHANGED', stored(), { fingerprint: 'other' }],
    ['OVER_LIMIT', stored({ max_total: 199 }), {}],
  ])('refuses with %s', (code, confirmation, over) => {
    expect(codeOf(decide(confirmation, { ...current, ...over }))).toBe(code);
  });

  it('names the first order when a used id comes back, even though the cart is empty by then', () => {
    const result = decide(stored({ used_at: now, order_id: 'ord_1' }), { ...current, fingerprint: 'empty cart' });
    expect(result).toMatchObject({ refusal: { code: 'CONFIRMATION_USED', order_id: 'ord_1' } });
  });

  it('asks again once above the threshold, and orders only with the second confirmation', () => {
    expect(codeOf(decide(stored(), { ...current, total: 2001 }))).toBe('ask_again');
    expect(codeOf(decide(stored({ stage: 2 }), { ...current, total: 2001 }))).toBe('order');
  });

  it('keeps a named limit hard, also for the second confirmation', () => {
    expect(codeOf(decide(stored({ stage: 2, max_total: 2000 }), { ...current, total: 2001 }))).toBe('OVER_LIMIT');
  });
});
