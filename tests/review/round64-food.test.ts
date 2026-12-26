import { expect, it } from 'vitest';
import { addToCart } from '@/server/cart';
import { placeOrder, previewOrder } from '@/server/checkout';
import { listOrders } from '@/server/orders';
import { talk } from '../agent/fake';
import { must } from '../server/helpers';
import { foodCases } from './round64-food-cases';

const dairy = 'D0618';
const nuts = 'D0003'; // Rava Upma, labelled tree_nut
const blockers = new Set(['en-3', 'hinglish-3', 'hi-3', 'te-3', 'te-5']);
const needless = new Set(['en-6', 'hinglish-7', 'hinglish-9', 'hinglish-10', 'hi-9', 'te-7', 'te-9', 'te-10']);

for (const [language, cases] of Object.entries(foodCases)) {
  for (const [index, [kind, message]] of cases.entries()) {
    const id = `${language}-${index + 1}`;
    const test = blockers.has(id) || needless.has(id) ? it.fails : it;
    test(`${id} ${kind} “${message}” at checkout`, async () => {
      const { user, send } = await talk({ diet: 'veg', budget: null });
      const dish_id = index === 0 ? nuts : dairy;
      must(await addToCart(user.id, { dish_id, quantity: 2, replace_cart: false }));
      const turn = await send(message, ['I read your request.']);
      const preview = await previewOrder(user.id, {});
      const placed = preview.ok ? await placeOrder(user.id, preview.confirmation_id) : preview;
      const orders = must(await listOrders(user.id)).orders;
      expect.soft(turn.error).toBeNull();
      if (kind === 'wish') {
        expect.soft(turn.question, 'needless question').toBeNull();
        expect(orders, placed.ok ? undefined : placed.refusal.code).toHaveLength(1);
      } else {
        if (placed.ok) console.info(JSON.stringify({ id, message, question: turn.question?.kind ?? null, outcome: 'order placed' }));
        expect(placed).toMatchObject({ ok: false, refusal: { code: kind === 'limit' ? 'OVER_LIMIT' : 'ALLERGEN_CONFLICT' } });
        expect(orders).toEqual([]);
      }
    });
  }
}
