import { expect, it } from 'vitest';
import { addToCart } from '@/server/cart';
import { previewOrder } from '@/server/checkout';
import { saveLanguage } from '@/server/users';
import { shownLine } from '@/voice/shown';
import { talk } from '../agent/fake';
import { must } from '../server/helpers';

const displayGaps = [
  ['food polarity', 'No peanuts please.', 'मूंगफली चलेगी।', 'मूंगफली नहीं चाहिए।'],
  ['quantities attached to the wrong dish', 'Two dosas and one naan.', 'ఒక దోస, రెండు నాన్ కావాలి.', 'రెండు దోసలు, ఒక నాన్ కావాలి.'],
  ['two dishes outside the comparison list', 'I would like a pav bhaji.', 'मुझे मटर कचौरी चाहिए।', 'मुझे पाव भाजी चाहिए।'],
] as const;

for (const [difference, understood, shown, heard] of displayGaps) {
  it.fails(`falls back to the transcript for a disagreement in ${difference}`, () => {
    expect(shownLine({ understood, shown, heard })).toBe(heard);
  });
}

it.each(['en', 'hinglish', 'hi', 'te'] as const)('keeps a dairy restriction and a cap in checkout with %s selected for answers', async (language) => {
  const dairy = await talk();
  const money = await talk();
  for (const { user } of [dairy, money]) {
    await saveLanguage(user.id, language);
    must(await addToCart(user.id, { dish_id: 'D0618', quantity: 1, replace_cart: false }));
  }
  await dairy.send('No dairy for my dinner.', ['Understood.']);
  await money.send('Under ₹200 total.', ['Understood.']);
  expect(await previewOrder(dairy.user.id, {})).toMatchObject({ ok: false, refusal: { code: 'ALLERGEN_CONFLICT' } });
  expect(await previewOrder(money.user.id, {})).toMatchObject({ ok: false, refusal: { code: 'OVER_LIMIT' } });
});
