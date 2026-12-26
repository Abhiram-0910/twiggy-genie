import { expect, it } from 'vitest';
import { addToCart } from '@/server/cart';
import { previewOrder } from '@/server/checkout';
import { saveLanguage } from '@/server/users';
import { shownLine } from '@/voice/shown';
import { spokenIn } from '@/voice/sentences';
import { must } from '../server/helpers';
import { bill, DISH, speak } from '../voice/helper';

const languages = [
  ['en', 'English', 'Yes', 'No dairy.', 'Dairy is fine.'],
  ['hinglish', 'Hinglish', 'Haan', 'Doodh nahi.', 'Doodh chalega.'],
  ['hi', 'Hindi', 'हाँ', 'दूध नहीं।', 'दूध चलेगा।'],
  ['te', 'Telugu', 'అవును', 'పాలు వద్దు.', 'పాలు సరే.'],
] as const;
const broken = {
  'no dish': (text: string) => text.replace('Kadai Paneer (Regular)', ''),
  'no quantity': (text: string) => text.replace('2 Kadai', 'Kadai'),
  'wrong total': (text: string, total: number) => text.replaceAll(`₹${total}`, `₹${total + 50}`),
};

for (const [code, language, yes, heard, localized] of languages) {
  it.each(Object.entries(broken))(`${language}: a reading with %s needs a tap`, async (_, change) => {
    const { user, say, read, orders } = await speak();
    await saveLanguage(user.id, code);
    const result = await say('Kadai paneer', { script: bill(DISH, 2) });
    const { text, receipt_id } = result.say!;
    const { total } = result.receipt!.receipt;
    const transcript = change(text, total);
    expect(transcript).not.toBe(text);
    expect(await read(transcript)).toBe(false);
    expect((await say(yes)).say?.text).toBe(spokenIn(language).misread);
    expect(await orders()).toBe(0);
    expect(await say('Yes', { heard: null, receipt_id })).toMatchObject({ outcome: 'ordered' });
    expect(await orders()).toBe(1);
  });

  it(`${language}: falls back to the transcript when a localized line loses the server's food rule`, async () => {
    const understood = 'No dairy.';
    const caseInput = { understood, shown: localized, heard };
    expect(shownLine(caseInput)).toBe(heard);
    const { user, say } = await speak();
    await saveLanguage(user.id, code);
    must(await addToCart(user.id, { dish_id: DISH, quantity: 1, replace_cart: false }));
    await say(understood, { heard, script: ['I read your request.'] });
    expect(await previewOrder(user.id, {})).toMatchObject({ ok: false, refusal: { code: 'ALLERGEN_CONFLICT' } });
  });
}
