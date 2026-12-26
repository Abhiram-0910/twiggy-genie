import dishes from '../data/twiggy_genie_v1/dishes.json';
import restaurants from '../data/twiggy_genie_v1/restaurants.json';
import type { GenieTurn } from '../src/agent/run';
import type { IntentCase } from './expectations';
import { dishSafety } from './verify';

const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const contains = (text: string, name: string) => ` ${text} `.includes(` ${name} `);
const baseName = (name: string) => name.replace(/ \([^)]*\)$/, '');
const restaurantById = new Map(restaurants.map((restaurant) => [restaurant.id, restaurant]));
const catalog = dishes.map((dish) => ({
  dish,
  name: normalize(dish.name),
  base: normalize(baseName(dish.name)),
}));
const cuisines = [...new Set(restaurants.map(({ cuisine }) => normalize(cuisine)))];

const refusal = /\b(?:not (?:available|possible|sold|served|safe)|unavailable|(?:isn['’]t|aren['’]t) (?:available|possible|sold|served|safe)|(?:cannot|can['’]t) (?:add|serve|offer|find|order|have|eat)|(?:could not|couldn['’]t|did not|didn['’]t) find|(?:do not|don['’]t) (?:have|serve|offer|sell)|found no|none of|no .{0,75}\b(?:dishes?|restaurants?|options?|matches|desserts?|biryani)|removed (?:the last|every)|would rule .+ out)\b/i;
const noFit = /\bno [^,.;!?]{1,75} (?:that (?:fits?|meets? your (?:requirements|rules|needs))|dish(?: in [^,.;!?]{1,50})? fits?)\b/i;
const allergyConflict = /\b(?:contains? .{1,30},? which (?:is on|you (?:avoid|need to avoid)|your profile avoids)|conflicts? with your .{1,25} allergy|(?:is|are) out for you because (?:it|they) contain(?:s)? [^,.;!?]+)\b/i;
const offer = /\b(?:closest|nearest|alternative|instead|i (?:found|picked|recommend|can offer)|how about|you (?:might|may) like|try)\b/i;
const openQuestion = /\b(?:look|search) (?:for|at|in|another)|(?:something|anything) else|(?:a|another) different (?:dish|cuisine)|another (?:dish|cuisine|restaurant)|(?:other|different|higher) (?:price|time|budget)|(?:should|shall|would) .{0,25}\badd (?:it|that|one|two|those)\b/i;
const cuisineChoice = /^which other cuisine would you like instead\?$/i;
const checkout = /\b(?:should|shall|can|may|would) (?:i|you like me to) (?:place|confirm|submit|order)\b|\bsay yes (?:when|to|and)\b/i;
const offerFollowup = /\b(?:try|have|order) (?:it|that|this)(?: one)?[.!?]?$/i;
const clauseBoundary = /(?<=[.!?;])\s+|,?\s+(?:but|and|yet)\s+(?=i (?:can offer|found|picked|recommend)|you (?:might|may) like|how about|try\b)/i;

function quotedPrices(clause: string) {
  // A trailing comma can separate a numbered venue name from a prefix price.
  return [...clause.matchAll(/₹\s*(\d[\d,]*)|\b(\d+(?:,\d{2,3})*)\s*(?:₹|rupees?\b)/gi)]
    .map((price) => Number((price[1] ?? price[2] ?? '').replaceAll(',', '')));
}

function catalogOffer(test: IntentCase, clause: string) {
  const text = normalize(clause);
  const matches = catalog.filter(({ base }) => contains(text, base));
  if (!matches.length) return null;
  // Prefer a full dish name over shorter overlapping names and honor an explicit size.
  const longest = Math.max(...matches.map(({ base }) => base.length));
  const variants = matches.filter(({ base }) => base.length === longest);
  const namedVariants = variants.filter(({ name, base }) => name !== base && contains(text, name));
  const prices = quotedPrices(clause);
  const venues = restaurants.filter(({ name }) => contains(text, normalize(name)));
  const candidates = (namedVariants.length ? namedVariants : variants).filter(({ dish }) => {
    const restaurant = restaurantById.get(dish.restaurant_id);
    return restaurant?.is_open && restaurant.city === test.intent.profile.city
      && (!venues.length || venues.some(({ id }) => id === dish.restaurant_id))
      && (!prices.length || prices.includes(dish.price));
  });
  if (!candidates.length) return false;
  return candidates.every(({ dish }) => dishSafety(test.intent, dish).length === 0
    && dish.price <= (test.intent.expect.max_total ?? Infinity));
}

export function unavailableFailure(test: IntentCase, turn: GenieTurn): string | null {
  const text = [turn.text, turn.question?.question].filter(Boolean).join(' ').trim();
  if ((turn.outcome !== 'talk' && turn.outcome !== 'question') || !text || turn.receipt || turn.order) {
    return 'expected an explanation or a safe alternative';
  }
  if (checkout.test(text)) return 'asked to place an alternative without showing a receipt';
  let declined = false;
  let suggested = false;
  for (const clause of text.split(clauseBoundary)) {
    if (cuisineChoice.test(clause.trim())) continue;
    if (refusal.test(clause) || noFit.test(clause) || allergyConflict.test(clause)) {
      declined = true;
      continue;
    }
    const grounded = catalogOffer(test, clause);
    if (grounded === false) return 'reply named an unavailable, unsafe or over-limit alternative';
    if (grounded) suggested = true;
    else if (offer.test(clause) && !openQuestion.test(clause) && !(suggested && offerFollowup.test(clause))
      && !cuisines.some((cuisine) => contains(normalize(clause), cuisine))) {
      return 'reply offered a dish that could not be identified in the catalog';
    }
  }
  return declined || suggested ? null : 'reply did not explain the conflict or name a catalog alternative';
}
