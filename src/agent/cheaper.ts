import type { AskedFor, Line, Profile } from '@/contract';
import { type Cheaper, cheaperOf } from '@/domain/cheaper';
import { addRules } from '@/domain/guard';
import { catalog } from '@/server/catalog';
import { isFriendLine } from './describe';
import { plain } from './plain';

const wordsOf = (text: string) => plain(text).split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
const CHEAP = new Set(wordsOf('cheaper cheapest sasta saste sasti सस्ता सस्ते सस्ती chavaka chavakaina chavakaindi chavakainadi చవక చవకైన చవకైనది చవకైనదే'));
/** Only with these the sentence takes the cheaper one and says nothing else. "Something cheaper" looks for another dish. */
const BESIDE = new Set(wordsOf(`yes yeah ok okay please then the one ones dish it that this take get give me i want will ll have swap switch to for with instead use us
  haan han ji mujhe woh wo wala wali wale waala le lo lijiye do de dijiye kar karo dena chahiye hi hai ही हाँ हां जी मुझे वो वह वाला वाली वाले ले लो लीजिए दो दे दीजिए कर करो चाहिए
  avunu sare naaku naku adi ade di dhi dhara dharadi dhara unnadi vunnadi tisuko teesuko tisukondi teesukondi ivvu ivvandi kavali marchu marchandi
  అవును సరే నాకు అది అదే ధర ధరది ధరకు ఉన్నది ఉన్న దాన్ని తీసుకో తీసుకోండి ఇవ్వు ఇవ్వండి కావాలి మార్చు మార్చండి`));

export type CheaperLine = { line: Line; cheaper: Cheaper };
/** The user's own dishes that the same kitchen also lists for less. */
export function cheaperLines(items: Line[], profile: Profile, bans: AskedFor | null): CheaperLine[] {
  const rules = addRules(profile, bans);
  return items.filter(({ name }) => !isFriendLine(name)).flatMap((line) => {
    const dish = catalog.dishes.find(({ id }) => id === line.dish_id);
    const cheaper = dish && cheaperOf(dish, catalog.dishes, rules);
    return cheaper ? [{ line, cheaper }] : [];
  });
}

/** The lines that "take the cheaper one" means: the named ones, or all that are possible. Null when the message says anything else. */
export function readCheaper(message: string, lines: CheaperLine[]): CheaperLine[] | null {
  if (!lines.length || message.includes('?')) return null;
  // "At a lower price" is one word in the other languages.
  let rest = ` ${wordsOf(message).join(' ')} `.replace(/ (?:తక్కువ ధర|takkuva dhara)/gu, ' cheaper dhara');
  const named = [...lines].sort((a, b) => b.line.name.length - a.line.name.length).filter(({ line }) => {
    const name = ` ${wordsOf(line.name).join(' ')} `;
    if (!rest.includes(name)) return false;
    rest = rest.replace(name, '  ');
    return true;
  });
  const words = rest.split(' ').filter(Boolean);
  const prices = new Set(lines.flatMap(({ cheaper }) => [String(cheaper.dish.price)]));
  if (!words.some((word) => CHEAP.has(word)) || !words.every((word) => CHEAP.has(word) || BESIDE.has(word) || prices.has(word))) return null;
  return named.length ? named : lines;
}
