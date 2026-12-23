import { describe, expect, it } from 'vitest';
import type { Cart, GenieMessage } from '@/contract';
import { billInTill } from '@/components/lib/till-state';

const line = (name: string, quantity: number) => ({ name, quantity, dish_id: 'D1' }) as Cart['items'][number];
const cart = (...items: Cart['items']) => ({ restaurant: null, items, item_count: items.length, total: 0 }) as Cart;
const receipt = { items: [line('Dosa', 1)] };
const soon = '2026-12-24T10:10:00Z';
const nowMs = Date.parse('2026-12-24T10:00:00Z');
const said = (role: 'user' | 'assistant', ...parts: [string, object?][]) => (
  { id: crypto.randomUUID(), role, parts: parts.map(([type, data]) => ({ type, data })) }) as unknown as GenieMessage;
const bill: [string, object] = ['data-receipt', { receipt_id: 'r1', expires_at: soon, receipt }];
const look = (messages: GenieMessage[], more: Partial<Parameters<typeof billInTill>[0]> = {}) => (
  billInTill({ messages, isBusy: false, nowMs, preview: null, cart: cart(line('Dosa', 1)), editedId: null, ...more }));

describe('the bill in the till', () => {
  const first = [said('user'), said('assistant', bill)];
  it('is the receipt of the newest answer', () => expect(look(first).bill).toMatchObject({ id: 'r1', from: 'chat' }));
  it('stays while Genie works on the next message, and goes when an answer came without one', () => {
    expect(look([...first, said('user')], { isBusy: true }).bill?.id).toBe('r1');
    expect(look([...first, said('user'), said('assistant', ['data-step'])], { isBusy: true }).bill?.id).toBe('r1');
    expect(look([...first, said('user'), said('assistant', ['data-question', {}])], { isBusy: true }).bill).toBeNull();
    expect(look([...first, said('user'), said('assistant', ['text'])]).bill).toBeNull();
  });
  it('goes when the cart holds something else, by a friend, by Genie or by hand', () => {
    expect(look(first, { cart: cart(line('Dosa', 2)) })).toEqual({ bill: null, gone: 'changed' });
    expect(look(first, { editedId: 'r1' }).bill).toBeNull();
  });
  it('goes with an order, with an outdated receipt and when its time is over', () => {
    expect(look([said('assistant', bill, ['data-order', {}])]).bill).toBeNull();
    expect(look([said('assistant', bill, ['data-error', { code: 'RECEIPT_OUTDATED' }])]).bill).toBeNull();
    expect(look(first, { nowMs: Date.parse(soon) })).toEqual({ bill: null, gone: 'expired' });
  });
  it('of a preview by hand comes before the one of the chat', () => {
    const preview = { confirmation_id: 'c1', expires_at: soon, receipt } as never;
    expect(look(first, { preview, editedId: 'r1' }).bill).toMatchObject({ id: 'c1', from: 'hand' });
  });
});
