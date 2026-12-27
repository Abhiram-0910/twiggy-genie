/** npx tsx scripts/language-check.ts: writes docs/language-check.md, every sentence that code says, beside its English one. */
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { Language } from '@/agent/language';
import { CITIES } from '@/contract';
import { caseWords } from '@/agent/case-words';
import { profileWords } from '@/agent/profile-words';
import { foodIn, LANGUAGES, sentencesIn } from '@/agent/sentences';
import { hi } from '@/components/words/hi';
import { te } from '@/components/words/te';
import { RESET_WORDS } from '@/server/reset-mail';
import { spokenIn } from '@/voice/sentences';

/** The values that stand in for a dish, a food or a sum. */
const bill = { items: [{ name: 'Masala Dosa', quantity: 2 }], total: 240 };
const FOODS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'egg', 'soy', 'shellfish', 'sesame', 'mustard', 'fish'];
const cell = (text: string) => text.replace(/\|/g, '\\|').replace(/\n/g, ' ');
const row = (...cells: string[]) => `| ${cells.map(cell).join(' | ')} |`;
const asked = ({ question, options = [] }: { question: string; options?: string[] }) => [question, options.length ? `[${options.join('] [')}]` : ''].filter(Boolean).join(' ');

/** What Genie says without a model, in the order in which it matters. */
function genie(language: Language): Record<string, string> {
  const say = sentencesIn(language);
  const voice = spokenIn(language);
  const own = profileWords(language);
  const report = caseWords(language);
  const [food, two] = [foodIn('peanut', language), foodIn('dairy', language)];
  return {
    ...Object.fromEntries(FOODS.map((name) => [`food ${name}`, foodIn(name, language)])),
    'question: a food': asked(say.safety.food(food, 0)), 'question: a food without a label': say.only_noted(foodIn('sesame', language)), 'question: an amount': asked(say.safety.sum('', 500)), 'question: both': asked(say.safety.both(two, 500)),
    'question: no label': asked(say.unlabelled(['mustard'])), 'closing question': say.closing(bill), 'second yes': asked(say.second_yes(2400, ['The total is above ₹2,000.'])),
    'bill, read aloud': voice.bill('2 Masala Dosa', 'Curry Leaf', 25, 240), 'asked once more': voice.again, 'asked once more, the question': voice.ask('2 Masala Dosa', 240), 'the words that order': voice.say_order, 'the bill was read wrong': voice.misread,
    'profile: saved': own.saved(own.line(own.fields.budget, '₹500', '₹300')), 'profile: may I save': `${own.ask(own.line(own.fields.foods, own.none, food))} [${own.yes_no.join('] [')}]`,
    'profile: a diet that allows more': own.ask(own.line(own.fields.diet, own.diets.nonveg, own.diets.jain)), 'profile: the other diets': own.line(own.fields.diet, own.diets.veg, own.diets.eggetarian),
    'profile: the old address, aloud': own.line(own.fields.address, 'Flat 1', own.old_address), 'profile: not changed': own.kept, 'profile: the same': own.same, 'profile: a value is missing': own.which(own.fields.city), 'profile: which city': own.which_city,
    'profile: arrival time': own.measured(CITIES[0]), 'profile: the bill is over': own.bill_over, 'profile: empty the cart?': own.empty(CITIES[0], CITIES[1]), 'profile: emptied': own.emptied, 'profile: cart kept': own.not_emptied(CITIES[0]),
    'profile: the cart changed and fits the new city': own.cart_fits('Pune'), 'profile: the language in the same question': own.answers('हिन्दी'),
    'also heard': voice.also([voice.no(food), voice.diet('veg'), voice.price(300), voice.minutes(30)]), 'spoken yes': say.spoken_yes,
    ...Object.fromEntries((['placed', 'look_again', 'new_receipt', 'here', 'order_unknown', 'cut_off', 'cut_off_nothing', 'language_set', 'as_spoken', 'food_question', 'item_question', 'restaurant_question'] as const).map((key) => [key, say[key]])),
    restaurant_missing: say.restaurant_missing('Curry Leaf'), 'no answer': voice.lost, 'no answer, but the order is there': voice.lost_ordered,
    'which order to cancel': asked(say.which_order(['Dosa Co 25, ₹272', 'Chaat Hub 1, ₹343'])), cancelled: say.cancelled,
    'request: for which dish': asked(say.which_dish(['No onion'], ['Masala Dosa', 'Rava Upma'])), 'request: written down': say.asked_kitchen(['No onion', 'Less oil']),
    'request: the kitchen says no': asked(say.cannot([{ text: 'No masala', dish: 'Masala Dosa', without: 'masala' }])), 'request: cook it anyway': say.cooks, 'request: two orders wait': say.tap_order,
    'cheaper dish: which one': asked(say.which_cheaper(['Masala Dosa', 'Rava Upma'])), 'cheaper dish: swapped': say.swapped('Masala Dosa', 212, 272),
    'report: somebody is unwell': report.ill,
    ...Object.fromEntries(Object.entries(report.kinds).map(([kind, text]) => [`report: ${kind}`, `${report.confirm('Masala Dosa', text, '1:20 pm')} [${report.yes_no.join('] [')}]`])),
    'report: the whole order': report.order_of, ...Object.fromEntries(Object.entries(report.ask).map(([what, text]) => [`report: which ${what}`, text])),
    'report: not made': report.not_filed, 'report: behind the decision': report.disagree,
    'none cancelled': say.kept, 'new limit': say.limit_set(600, 300),
    ...Object.fromEntries(Object.entries(say.refused).map(([code, text]) => [`refused ${code}`, text])),
    ...Object.fromEntries(Object.entries(say.errors).map(([code, text]) => [`error ${code}`, text])),
  };
}

export function languageCheck(): string {
  const all = Object.fromEntries(LANGUAGES.map((language) => [language, genie(language)])) as Record<Language, Record<string, string>>;
  const keys = [...new Set(LANGUAGES.flatMap((language) => Object.keys(all[language])))];
  return [
    '# Sentences to check with a native speaker', '',
    'Written by `npx tsx scripts/language-check.ts` from the code, so do not edit it by hand. Correct a sentence in the file named above its table, then run the script again.', '',
    '**The owner read the Hindi and Telugu sentences of version `063a081` on 27 December 2026. Nobody has read the ones that came later.** The first part of each table is about allergens, diet, money and the yes. Please read that part first: a wrong word there can cost somebody money or health.', '',
    '`{total}`, `{foods}` and the like stand for values. They must stay as they are. Names of dishes and restaurants, prices and numbers stay as the data has them.', '',
    '## What Genie says (src/agent/sentences.ts, src/agent/profile-words.ts, src/agent/case-words.ts, src/voice/sentences.ts)', '',
    'An empty cell under English means that English takes the sentence of the server, which names the dish and the numbers. Shown with an example bill.', '',
    row('Where', 'English', 'Hinglish', 'Hindi', 'Telugu'), row('---', '---', '---', '---', '---'),
    ...keys.map((key) => row(key, ...LANGUAGES.map((language) => all[language][key] ?? ''))), '',
    '## The mail for a new password (src/server/reset-mail.ts)', '',
    row('Where', 'English', 'Hinglish', 'Hindi', 'Telugu'), row('---', '---', '---', '---', '---'),
    ...(['subject', 'asked', 'button', 'rules', 'not_you'] as const).map((key) => row(key, ...(['en', 'hinglish', 'hi', 'te'] as const).map((language) => RESET_WORDS[language][key]))), '',
    '## The page (src/components/words/hi.ts, src/components/words/te.ts)', '',
    'Hinglish has no page of its own: who chooses it hears and reads Genie in Hinglish, and the page stays English.', '',
    row('English', 'Hindi', 'Telugu'), row('---', '---', '---'),
    ...(Object.keys(hi) as (keyof typeof hi)[]).map((key) => row(key, hi[key], te[key])), '',
  ].join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) writeFileSync('docs/language-check.md', languageCheck());
