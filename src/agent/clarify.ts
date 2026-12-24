import { type Cart, CITIES, DIETS, type Profile } from '@/contract';
import { catalog } from '@/server/catalog';
import { CITY_ALIASES } from '../../data/twiggy_genie_v1/labels';
import { withoutCuisines } from './cuisines';
import { isFriendLine } from './describe';
import { plain } from './plain';

const only = (...wishes: string[]) => new RegExp(`^(?:${wishes.join('|')})[\\s.!?।]*$`, 'iu');
/** A wish that names no food, no taste and no limit, in the four languages. */
const VAGUE = only(
  '(?:(?:i (?:want|need|would like)|(?:please )?(?:get|bring|find|recommend|give|order)(?: me)?) )?(?:(?:anything|something|food|a meal)(?: (?:nice|good|tasty|to eat))?|(?:anything|whatever) (?:is good|you recommend))(?: please)?',
  "surprise me(?: please)?|feed me|i(?:['’]m| am) (?:so |very )?hungry",
  '(?:mujhe )?(?:kuchh?|kuch bhi) (?:bhi|acch?a|achh?a|badh?iya|mast)(?: sa)?(?: (?:khana|khila ?o|khila ?do|chahiye|chalega|de ?do|mangwa ?o|bata ?o))*|(?:mujhe )?(?:bahut )?bhoo?kh? lagi hai',
  '(?:मुझे )?कुछ (?:भी|अच्छा|बढ़िया)(?: सा)?(?: (?:खाना|खिलाओ|खिला दो|चाहिए|चलेगा|दे दो|मँगवाओ|मंगवाओ|बताओ))*|(?:मुझे )?(?:बहुत )?भूख लगी है',
  '(?:నాకు )?ఏదైనా(?: (?:మంచిది|మంచి|భోజనం|ఇవ్వు|ఇవ్వండి|కావాలి|పర్వాలేదు|చెప్పండి))*|(?:నాకు )?ఆకలి(?:గా ఉంది|వేస్తోంది)|ఆకలేస్తోంది',
  '(?:naa?ku )?emaina(?: (?:manchidi|manchi|bhojanam|ivvu|ivvandi|kaa?vali|parledu|parvaledu))*|(?:naa?ku )?aa?kali(?:ga undi| vestondi)',
);
/** Said to a question it means "choose for me". Alone it can belong to a receipt, so it is no wish. */
const YOUR_CHOICE = only(
  "(?:you|genie)(?: can)? (?:decide|choose|pick)|(?:it['’]?s )?up to you|your (?:choice|call)|whatever|no idea|(?:i )?(?:don['’]?t|do not) (?:know|mind|care)|(?:i['’]?m )?not sure",
  '(?:jo )?(?:aap|tum) (?:hi )?(?:chaho|chahe|kaho|batao|bata do|decide karo|choose karo)|pata nahi(?:n)?',
  '(?:जो )?(?:आप|तुम) (?:ही )?(?:चाहो|चाहें|कहो|बताओ|बता दो|तय करो)|पता नहीं',
  'మీ ఇష్టం|మీరే (?:చెప్పండి|ఎంచుకోండి)|తెలియదు|m(?:ee|i) ishtam|meere cheppandi|teliyadu',
);
export const leavesTheChoice = (reply: string) => [VAGUE, YOUR_CHOICE].some((words) => words.test(plain(reply)));
/** Only when the message starts with it. In "a curry, and make it spicy" the dish is named. */
const EDIT = /^(?:(?:please|ok(?:ay)?|now|then|and|no|yes|can you|could you)[,.]? )*(?:make|change|set|swap|replace|remove|double|triple|halve) it\b/iu;
const RESTAURANT = /\bfrom (?:the )?["“']?([^,.!?;"”]+?)(?=\s+(?:please|under|within|in|by|around|without|with|and|or|so|but|tonight|today|tomorrow|now|for (?:me|two|three|four|\d+)|that (?:arrives|delivers))\b|[,.!?;"”]|$)/i;
/** "a good place", "my last order", "the same one": words that describe a kitchen, so none of them is its name. */
const DESCRIBES = /^(?:an?|any|some|one|my|our|your|this|that|these|those|here|there|it|same|which|what|where|wherever|whichever|somewhere|anywhere|nearby|first|second|third|last|next|previous|other|another|top|\p{L}+est)(?!\p{L})/iu;
const PLAIN = new Set(['restaurant', 'restaurants', 'kitchen', 'kitchens', 'place', 'places', 'cafe', 'food', 'menu', 'list', 'home', 'cart', 'order', 'orders',
  'yesterday', 'usual', 'good', 'nice', 'rated', 'cheap', 'open', 'non', 'app', 'cuisine', 'cuisines']);
/** "Vegetarian" is "veg" too. */
const DIET = new RegExp(`^(?:${DIETS.join('|')})(?:etarian)?$`);
const clean = (value: string) => (value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(' ');
const PLACES = [...CITIES, ...Object.keys(CITY_ALIASES)].map((name) => name.toLowerCase());

function describes(named: string): boolean {
  if (DESCRIBES.test(named)) return true;
  const rest = PLACES.reduce((text, place) => text.replaceAll(place, ' '), withoutCuisines(named).toLowerCase());
  return clean(rest).split(' ').every((word) => !word || PLAIN.has(word) || DIET.test(word));
}
/** The name alone, without its number, or with more words behind it. "Hub 999" is not "Hub 1". */
function isKitchen(requested: string, name: string): boolean {
  const full = clean(name);
  const bare = full.replace(/ \d+$/, '');
  return requested === bare || `${requested} `.startsWith(`${full} `) || (requested.startsWith(`${bare} `) && !/^\d/.test(requested.slice(bare.length + 1)));
}

export function clarification(message: string, profile: Profile, cart: Cart) {
  const named = message.match(RESTAURANT)?.[1]?.trim();
  // Require an explicit source in an ordering request. "Do I track it from here?" is a different kind of turn.
  if (named && (/\b(?:restaurant|kitchen|cafe|diner|bistro)\b|\d$/i.test(named)
    || /\b(?:order|get|want|have|bring|pick|something|anything|try|food|menu|dishes)\b/i.test(message))) {
    const requested = clean(named);
    const known = catalog.restaurants.filter(({ name }) => isKitchen(requested, name));
    const missing = known.length ? !known.some(({ city }) => city === profile.city) : !describes(named);
    if (requested && missing) return { kind: 'restaurant', name: named } as const;
  }
  // In a group "it" is a dish of the host, because only a friend can change the friend's own.
  if (EDIT.test(plain(message)) && cart.items.filter(({ name }) => !isFriendLine(name)).length !== 1) return { kind: 'item' } as const;
  if (VAGUE.test(plain(message))) return { kind: 'food' } as const;
  return null;
}
