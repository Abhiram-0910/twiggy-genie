import type { CaseKind, Diet, PromisedOrder } from '@/contract';
import { allergensOf, END, START } from './bans';
import { plain } from './plain';
import { inDigits } from './quantity';
import { AGAINST, readWishes, tagAll } from './requests';

/*
 * "The raita was missing" (D345). Code reads what is reported, finds the order and the dish, and asks before anything is written down.
 * What it cannot read goes on to the model, which decides nothing here and names no amount.
 */

const re = (...words: string[]) => new RegExp(`${START}(?:${words.join('|')})${END}`.normalize('NFC'), 'u');

/** Somebody is unwell now or was after eating. "It gives me a rash" beside a wish is a rule for the order, and requests.ts reads that. */
const ILL = re(
  '(?:having|had|got|have) (?:an? )?(?:allergic |bad |severe |strong |mild )?reaction(?: (?:to|from|after))?', 'allergic reaction', '(?:feel|feeling|felt|fell|got) (?:very |so |really |quite )?(?:sick|ill|unwell|nauseous|dizzy)', 'vomit(?:ing|ed)', 'throwing up|threw up|food poisoning',
  "(?:can't|cant|cannot|can not) breathe|trouble breathing|hard to breathe", '(?:throat|face|lips?|tongue|mouth) (?:is|are|has|feels?|got) (?:\\p{L}+ )?(?:swelling|swollen|closing|tight)', '(?:sick|ill|unwell) (?:after|from) (?:eating|the food|that food|this food)',
  'ulti(?:yan)? (?:ho|aa|kar)\\p{L}*(?: \\p{L}+)?', 'tab[iy]+at (?:kharab|bigad)\\p{L}*', 'saans nahi\\p{L}* (?:aa|le)\\p{L}*', 'khane ke baad (?:bimaar|bimar)', 'उल्टी|उल्टियां|उल्टियाँ|तबीयत (?:खराब|ख़राब|बिगड़)[\\p{L}\\p{M}]*|तबियत खराब|सांस नहीं|साँस नहीं|रिएक्शन (?:हो|हुआ)',
  'vanthulu|vaanthulu|vantulu|oopiri (?:aada|andat)\\p{L}*|vontlo baagoledu', 'వాంతులు|వాంతి|ఊపిరి (?:ఆడ|అంద)[\\p{L}\\p{M}]*|ఒంట్లో బాగోలేదు|ఒంట్లో బాలేదు|రియాక్షన్ (?:వచ్చ|అయ)[\\p{L}\\p{M}]*',
);
/** What a food always does to him is an allergy, so a rule for the order, and no emergency now. */
const ALWAYS = re('if|whenever|every time|when(?: ever)? i (?:eat|have|drink|take|get)', '(?:khane|peene|khaane) se|(?:khaun|khau|piyun|khata hoon|khati hoon|kha loon) to', '(?:खाने|पीने) से|(?:खाऊँ|खाऊं|पीऊँ|पिऊं|हूँ|हूं|लूँ|लूं) तो', '(?:tint|thint|taag|padi|vas)(?:e|te|ithe|ite|the)', '[\\p{L}\\p{M}]+(?:తే|టే)');
export const feelsIll = (message: string) => ILL.test(plain(message)) && !ALWAYS.test(plain(message));

/** Something has come already. Without such a word "cold" and "wrong dish" are wishes for an order. */
const PAST = re(
  "was|were|wasn't|weren't|came|arrived|found|got|received|sent|gave|brought|delivered|had|is|are|reached|turned out", 'aa?y[aie]+|mil[aie]|thi|tha|nikl[aie]|bheja|gay[aie]|hua', 'आया|आयी|आई|आए|मिला|मिली|मिले|था|थी|थे|निकला|निकली|भेजा|गया|गई|है|हैं',
  'vach[ci]\\p{L}*|undi|unn?ayi|pamp\\p{L}*|ayy?indi|ayipoyindi', 'వచ్చ[\\p{L}\\p{M}]*|ఉంది|ఉన్నాయి|ఉండింది|పంప[\\p{L}\\p{M}]*|అయ్యింది|అయింది|అయిపోయ[\\p{L}\\p{M}]*|పోయింది',
);
/** His own mistake or a wish for a cart is no report. */
const OWN = re('i (?:ordered|picked|chose|added|selected|took|typed|said) the wrong', "i (?:don't|do not|didn't|did not) (?:get|understand) (?:it|that|you|what|why|how)", 'please (?:order|add|get me|bring)', 'order me|get me|i want|i would like|show me');

const MISSING = re(
  "missing", "(?:did not|didn't|didnt|have not|haven't|havent|has not|hasn't) (?:get|got|receive|received|come|came|arrive|arrived|send|sent|delivered|included)", '(?:not|never) (?:got|received|came|come|arrived|sent|delivered|included|there|in the (?:bag|box|parcel))', '(?:you|they) (?:forgot|left out|missed)', 'there (?:was|were) no',
  '(?:nahi+n?|nai) (?:aa?y[aie]+|mil[aie]|bheja|bheji|diya|di|tha|thi)', 'ga+yab|missing (?:tha|thi|hai)', '(?:नहीं|नही) (?:आया|आयी|आई|आए|मिला|मिली|मिले|भेजा|भेजी|दिया|दी|था|थी)|गायब|ग़ायब|छूट गया|छूट गई',
  'raa?le+du|ivvale+du|pampale+du|miss ayy?ind[iy]\\p{L}*', 'రాలేదు|ఇవ్వలేదు|పంపలేదు|మిస్ అయ్యింది|మిస్ అయింది|మిస్సయింది|మిస్సయ్యింది',
);
const WRONG = re(
  'wrong (?:dish|item|food|order|thing|one|meal|curry|parcel)', '(?:got|received|sent|gave|came|delivered|brought) (?:me )?(?:[\\p{L}@_]+ ){1,5}instead', 'not what i (?:ordered|asked for)', "isn't what i ordered", '(?:another|different|someone else\'s|somebody else\'s) (?:dish|item|food|order)',
  '(?:galat|doosr[ai]|dusr[ai]|kisi aur k[ai]) (?:dish|khana|item|order|cheez|chiz)', '(?:गलत|ग़लत|दूसरा|दूसरी) (?:डिश|खाना|आइटम|ऑर्डर|आर्डर|चीज़|चीज)', '(?:thappu|tappu|vere|veredi) (?:dish|item|vantakam|order|food)', '(?:తప్పు|వేరే) (?:వంటకం|డిష్|ఐటమ్|ఆర్డర్|ఫుడ్|ఐటెం)',
);
const LATE = re(
  '(?:came|arrived|was|were|delivered|reached|got here|got it) (?:[\\p{L}]+ ){0,3}late', 'took (?:too|so|very|really) long', '(?:der|late)(?: se)? (?:aa?y[aie]+|mil[aie]|pahunch[aie])', '(?:देर से|लेट) (?:आया|आयी|आई|मिला|मिली|पहुंचा|पहुँचा)',
  '(?:aa?la+sya\\p{L}*|late ?ga|late) vach\\p{L}*', '(?:ఆలస్యంగా|లేట్ ?గా|లేటుగా) వచ్చ[\\p{L}\\p{M}]*',
);
const BAD = re(
  'cold|stale|spoil(?:ed|t)|rotten|spil(?:led|t)|leak(?:ed|ing)|burn(?:t|ed)|undercooked|uncooked|raw|soggy|smell(?:ed|s|y)|inedible|damaged|crushed|expired', '(?:a )?(?:hair|insect|fly|bug|cockroach|stone|plastic) in (?:it|the|my)',
  'thand[aie]|basi|baasi|kharab|jala hua|jali hui|kach+a', 'ठंडा|ठंडी|ठंडे|ठण्डा|बासी|खराब|ख़राब|जला हुआ|जली हुई|कच्चा|कच्ची', 'challag[ai]\\p{L}*|chall[ae]rip\\p{L}*|paa?dai\\p{L}*|maad[ip]\\p{L}*', 'చల్లగా|చల్లార[\\p{L}\\p{M}]*|పాడై[\\p{L}\\p{M}]*|మాడి[\\p{L}\\p{M}]*|పాడయ[\\p{L}\\p{M}]*',
);
const IGNORED = re(
  '(?:ignored|forgot|missed) (?:my|the|our) (?:request|requests|note|instructions?)', "(?:did not|didn't|didnt) (?:follow|respect|listen to|read|do) (?:my|the|our|what) (?:\\p{L}+ ?){1,4}", '(?:request|requests|note) (?:was|were) (?:not followed|ignored|not done)',
  '(?:request|baat) (?:nahi+n? (?:maani|mani|suni)|ignore)\\p{L}*', '(?:रिक्वेस्ट|बात) (?:नहीं (?:मानी|सुनी)|अनसुनी)', '(?:request|cheppindi|adigindi) (?:pattinchukole\\p{L}*|cheyale\\p{L}*)', '(?:రిక్వెస్ట్|చెప్పింది|అడిగింది) (?:పట్టించుకోలేదు|చేయలేదు)',
);
/** Something was in the food, as a tag of bans.ts or requests.ts. */
const INSIDE = re(
  '(?:there (?:was|were|is|are)|it had|(?:dosa|dish|food|curry|rice|order|it) (?:still )?(?:had|has|contained|came with)|found|still had|full of|too much|tasted of) (?:(?:some|extra|a lot of|lots of|pieces of|still|a|an|lot of|too much|so much) ){0,2}@(\\w+)', '(?<!(?:no|less|more|extra|without|with|add|any) )@(\\w+) (?:(?:was|were|is|are) )?(?:still )?(?:in|inside|on) (?:it|my|the|that)',
  '(?:it|dish|food|dosa|curry) (?:was|is|came) (?:too|very|so|extremely|still|really) @(\\w+)', '@(\\w+) (?:bhi )?(?:tha|thi|mil[aie]|nikl[aie]|daal[ae]|dal[ae]|daal diya|dal diya)', '@(\\w+) (?:था|थी|थे|मिला|मिली|निकला|निकली|डाला|डाली|डाल दिया)',
  '@(\\w+) (?:undi|unn?ayi|vesar\\p{L}*|vach\\p{L}*)', '@(\\w+) (?:ఉంది|ఉన్నాయి|ఉండింది|వేశారు|వేసారు|వచ్చ[\\p{L}\\p{M}]*)',
);
const MEAT = re('non ?-?veg(?:etarian)?|meat|chicken|mutton|beef|pork', 'मांस|नॉन ?वेज|चिकन|मटन', 'మాంసం|నాన్ ?వెజ్|చికెన్|మటన్');
const NOT_VEG = re("(?:not|wasn't|isn't) (?:even )?(?:veg|vegetarian|jain)");
const IS_MEAT = new Set(['chicken', 'mutton', 'beef', 'pork', 'meat', 'nonveg']);
/** No dish is meant but the whole parcel. */
const WHOLE = re('(?:my|the|whole|entire|full) (?:order|food|parcel|delivery)|mera (?:order|khana)|मेरा (?:ऑर्डर|आर्डर|खाना)|naa order|నా ఆర్డర్|ఆర్డర్ రాలేదు|order (?:nahi+n?|raa?le+du)');
const PART = re('missing (?:the |a |an |my |one )?(?!please|help)\\p{L}{3,}', 'something|item|items|one|dish|part|some|thing|kuch|ek|कुछ|एक|okati|edo|ఒకటి|ఏదో');
const ALL_OF_IT = re('whole|entire|full|poora|pura|पूरा|motham|మొత్తం');
/** Such a question about a dish needs no question mark. */
const ASKS = /^(?:which|what|does|do|is|are|kya|kaun\p{L}*|क्या|कौन)(?![\p{L}\p{M}])/u;
const WHY = /^(?:why|how come|kyun?|kyon|क्यों|enduku|ఎందుకు)(?![\p{L}\p{M}])/u;

/** What the message reports. `food`: something that was in the dish. Null when it reports nothing that code can read. */
export type Complaint = { kind: Exclude<CaseKind, 'request_not_followed' | 'against_my_rules'>; whole?: true } | { kind: 'inside'; /** As the rules and the requests call it. "Nuts" are two. */ foods: string[] } | { kind: 'ignored' };

export function readComplaint(message: string): Complaint | null {
  const text = plain(message);
  if (OWN.test(text) || ASKS.test(text) || (/[?？]/.test(text) && !WHY.test(text))) return null;
  if (IGNORED.test(text)) return { kind: 'ignored' };
  const tags = tagAll(message);
  const inside = tags.match(INSIDE)?.slice(1).find(Boolean);
  if (inside && PAST.test(text) && !IS_MEAT.has(inside) && !/(?:there (?:was|were)|had|has) no /.test(text)) return { kind: 'inside', foods: allergensOf(inside).length ? allergensOf(inside) : [inside] };
  if (PAST.test(text) && (NOT_VEG.test(text) || (MEAT.test(text) && /(?<!\p{L})(?:in|instead|inside|mein|me|usme|isme|had|में|లో|నిక|got|came)(?![\p{L}\p{M}])/u.test(text) && !MISSING.test(text) && !BAD.test(text)))) return { kind: 'inside', foods: ['meat'] };
  if (LATE.test(text)) return { kind: 'late' };
  if (MISSING.test(text)) return WHOLE.test(text) && !PART.test(text) ? { kind: 'other', whole: true } : { kind: 'missing' };
  if (WRONG.test(text) && PAST.test(text)) return { kind: 'wrong_dish' };
  if (BAD.test(text) && PAST.test(text)) return { kind: 'other' };
  return null;
}

/** Words of a name that say nothing about the dish. */
const SIZE = new Set(['regular', 'large', 'combo', 'special', 'half', 'full', 'friend', 'veg']);
const wordsOf = (text: string) => plain(text).split(/[^\p{L}\p{M}\p{N}]+/u).filter((word) => word.length > 2 && !SIZE.has(word) && !/^\d+$/.test(word));
/** Is this word the food that was found? "There was onion in it" names no Onion Dosa. */
function isFound(word: string, foods: string[]): boolean {
  const tag = /@(\w+)/.exec(tagAll(word))?.[1];
  return tag !== undefined && (foods.includes(tag) || (foods.includes('meat') && IS_MEAT.has(tag)) || allergensOf(tag).some((food) => foods.includes(food)));
}
/** Where the message points: the lines with the most of its words. */
function linesNamed(message: string, orders: PromisedOrder[], foods: string[] = []): Place[] {
  const said = new Set(wordsOf(message).filter((word) => !isFound(word, foods)));
  const all = orders.flatMap((order) => order.items.map((line) => ({ order, dish: line.name, hits: wordsOf(line.name).filter((word) => said.has(word)).length })));
  const most = Math.max(0, ...all.map(({ hits }) => hits));
  return most ? all.filter(({ hits }) => hits === most) : [];
}

type Place = { order: PromisedOrder; dish: string };
/** What will be written down, or what is still open. It lies in the chat until the user says yes. */
export type Report = {
  kind: CaseKind; words: string; ill?: true; order_id?: string; dish?: string; quantity?: number; of?: number; request_id?: string;
  /** The buttons of the last question and what each one means. */
  options?: { label: string; order_id: string; dish?: string; request_id?: string }[];
};
export type Rules = { diet: Diet; allergens: string[]; unlabelled_allergies: string[] };

const WINDOW_MS = 24 * 3_600_000;
export const deliveredAt = (order: PromisedOrder) => order.status_history?.find(({ status }) => status === 'DELIVERED')?.reached_at;
/** Orders that a report can be about, newest first. */
export const reportable = (orders: PromisedOrder[], now: Date) => orders.filter((order) => {
  const at = order.status === 'DELIVERED' ? deliveredAt(order) : undefined;
  return at !== undefined && now.getTime() - Date.parse(at) <= WINDOW_MS;
});

export type NextStep = { ask: 'dish' | 'order' | 'request'; options: Place[] | (Place & { request_id: string; text: string })[] } | { ready: Report };

const requestsAbout = (orders: PromisedOrder[], foods?: string[]) => orders.flatMap((order) => (order.kitchen_requests ?? [])
  .filter(({ text }) => !foods || readWishes(text).some(({ about }) => foods.includes(about)))
  .map(({ id, text, dish }) => ({ order, dish, request_id: id, text })));

/** What a food in the dish means for this user: a broken rule, a request that was not followed, or neither. */
function kindOf(found: Complaint, requests: number, rules: Rules): CaseKind {
  if (found.kind === 'ignored') return requests ? 'request_not_followed' : 'other';
  if (found.kind !== 'inside') return found.kind;
  const { foods } = found;
  const breaks = foods.some((food) => AGAINST[rules.diet].includes(food) || rules.allergens.includes(food) || rules.unlabelled_allergies.includes(food));
  return breaks ? 'against_my_rules' : requests ? 'request_not_followed' : 'other';
}

/** "Both", or a number that the line can have. Otherwise one. */
export function portionsSaid(message: string, of: number): number {
  if (of === 1) return 1;
  if (/(?<!\p{L})(?:both|all|dono|saare|sab|दोनों|सभी|సభ|rendu|రెండూ|anni|అన్నీ)(?![\p{L}\p{M}])/u.test(plain(message))) return of;
  const fit = [...inDigits(message).matchAll(/(ordered |asked for |paid for |got |received |out of |of )?(?<![\d:.,₹])(\d{1,2})(?![\d:]|[.,]\d)/gi)]
    .map(([, before, number]) => ({ before, number: Number(number) })).filter(({ number }) => number >= 1 && number <= of);
  // How many he ordered or got is not how many were missing. When two numbers are left, the smaller one: the question shows it.
  const said = fit.filter(({ before }) => !before);
  return fit.length ? Math.min(...(said.length ? said : fit).map(({ number }) => number)) : 1;
}

/** Finds order, dish and request for a report, or the one thing to ask. `orders`: what can be reported, newest first and never empty. */
export function placeReport(said: Complaint, message: string, orders: PromisedOrder[], rules: Rules, ill: boolean): NextStep {
  const foods = said.kind === 'inside' ? said.foods : undefined;
  const named = linesNamed(message, orders, foods);
  // "My order was missing the raita" is about the raita. "My whole order" stays whole.
  const found: Complaint = 'whole' in said && named.length && !ALL_OF_IT.test(plain(message)) ? { kind: 'missing' } : said;
  // A dish that is named is meant: a request on another one has nothing to do with it.
  const about = requestsAbout(orders, foods).filter(({ order, dish }) => !named.length || named.some((place) => place.order === order && place.dish === dish));
  const kind = kindOf(found, about.length, rules);
  const report: Report = { kind, words: message.slice(0, 500), ...(ill && { ill }) };
  if (kind === 'request_not_followed') {
    const [one, ...others] = about;
    if (others.length) return { ask: 'request', options: about };
    return { ready: complete({ ...report, request_id: one!.request_id }, one!, message) };
  }
  if (kind === 'missing' || kind === 'wrong_dish') {
    // Without the name of a dish the newest order is no proof: with several orders the user says which.
    const places = named.length ? named : orders.flatMap((order) => order.items.map(({ name }) => ({ order, dish: name })));
    const [one, ...others] = places;
    return others.length ? { ask: 'dish', options: places } : { ready: complete(report, one!, message) };
  }
  const meant = [...new Set((named.length ? named.map(({ order }) => order) : orders))];
  const [order, ...more] = meant;
  if (more.length) return { ask: 'order', options: meant.map((one) => ({ order: one, dish: '' })) };
  const dish = kind === 'other' && !('whole' in found) ? named.length === 1 ? named[0]!.dish : undefined : undefined;
  return { ready: { ...report, order_id: order!.order_id, ...(dish && { dish }) } };
}

export function complete(report: Report, { order, dish }: Place, message: string): Report {
  const of = order.items.find(({ name }) => name === dish)?.quantity ?? 1;
  return { ...report, order_id: order.order_id, dish, quantity: portionsSaid(message, of), of, options: undefined };
}

const DISAGREES = re("i (?:disagree|do not agree|don't agree|dont agree|do not accept(?: (?:it|this|that))?)", 'main (?:sahmat nahi+n?|nahi+n? maant[ai])|mujhe (?:manzoor|manjoor) nahi+n?', 'मैं सहमत नहीं|मुझे मंज़ूर नहीं|मुझे मंजूर नहीं', 'nenu (?:oppukon[ue]\\p{L}*|angeekarinchanu)', 'నేను (?:ఒప్పుకోను|ఒప్పుకోవడం లేదు|అంగీకరించను)');
/** Only the words themselves: a whole sentence of its own may say something else. */
export const disagrees = (message: string) => DISAGREES.test(plain(message)) && plain(message).split(' ').length <= 8;
/** Which button the message means: its label, or the one whose dish it names. */
export function chosenOption(message: string, options: NonNullable<Report['options']>) {
  const text = plain(message);
  const same = options.filter(({ label }) => plain(label) === text);
  if (same.length === 1) return same[0];
  const said = new Set(wordsOf(message));
  const hits = options.map((option) => ({ option, hits: wordsOf(option.label).filter((word) => said.has(word)).length }));
  const most = Math.max(0, ...hits.map((one) => one.hits));
  const best = most ? hits.filter((one) => one.hits === most) : [];
  return best.length === 1 ? best[0]!.option : undefined;
}
