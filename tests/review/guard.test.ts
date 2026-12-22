import { expect, it } from 'vitest';
import { POST as evalToken } from '@/app/api/eval/token/route';
import { parseAllergies } from '@/domain/guard';
import { sortArguments } from '@/server/aliases';

it('preserves unlabelled foods when a free-text allergy entry also names a labelled one', () => {
  expect(parseAllergies(['peanut and sesame'])).toEqual({
    allergens: ['peanut'],
    unlabelled_allergies: ['sesame'],
  });
});

it('requires clarification for an unknown ingredient restriction rather than treating it as cosmetic', () => {
  expect(sortArguments('preview_order', { ingredient_restrictions: ['peanut'] })).toEqual({
    input: {},
    ignored: [],
    unclear: ['ingredient_restrictions'],
  });
});

it('refuses an unknown allergy field in the strict eval-token JSON body', async () => {
  const request = new Request('http://localhost/api/eval/token', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ city: 'Bengaluru', diet: 'nonveg', allergens: [], allergy_notes: ['peanut'] }),
  });
  const response = await evalToken(request);
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ ok: false, refusal: { code: 'INVALID_INPUT' } });
});
