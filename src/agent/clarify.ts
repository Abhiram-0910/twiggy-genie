import type { Cart, Profile } from '@/contract';
import { catalog } from '@/server/catalog';

const VAGUE = /^(?:(?:i (?:want|need|would like)|(?:please )?(?:get|bring|find|recommend|give|order)(?: me)?) )?(?:(?:anything|something|food|a meal)(?: (?:nice|good|tasty|to eat))?|(?:anything|whatever) (?:is good|you recommend))(?: please)?[.!?]*$/iu;
const EDIT = /\b(?:make|change|set|swap|replace|remove|double|triple|halve) it\b/iu;
const RESTAURANT = /\bfrom (?:the )?["“']?([^,.!?;"”]+?)(?=\s+(?:please|under|within|without|for (?:me|two|three|four|\d+)|that (?:arrives|delivers))\b|[,.!?;"”]|$)/i;
const ANYWHERE = /^(?:any(?:where| place| restaurant| kitchen)|wherever|nearby|somewhere(?: nearby)?|the same (?:place|restaurant)|there|my usual(?: place| restaurant)?)$/i;
const clean = (value: string) => (value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(' ');

export function clarification(message: string, profile: Profile, cart: Cart) {
  const named = message.match(RESTAURANT)?.[1]?.trim();
  // Require an explicit source in an ordering request. "Do I track it from here?" is a different kind of turn.
  if (named && !ANYWHERE.test(named) && (/\b(?:restaurant|kitchen|cafe|diner|bistro)\b|\d$/i.test(named)
    || /\b(?:order|get|want|have|bring|pick|something|anything|try|food|menu|dishes)\b/i.test(message))) {
    const requested = clean(named);
    const exists = catalog.restaurants.some(({ name, city }) => {
      const nameKey = clean(name);
      return city === profile.city && (nameKey === requested || nameKey.replace(/ \d+$/, '') === requested);
    });
    if (requested && !exists) return { kind: 'restaurant', name: named } as const;
  }
  if (EDIT.test(message) && cart.items.length !== 1) return { kind: 'item' } as const;
  if (VAGUE.test(message.trim())) return { kind: 'food' } as const;
  return null;
}
