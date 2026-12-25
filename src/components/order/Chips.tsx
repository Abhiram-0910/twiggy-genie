'use client';

import { useTheDesk } from '@/components/frame/DeskProvider';
import { hasWords, toggleWords } from '@/components/lib/rule-rows';
import { useChoices } from '@/components/lib/use-choices';
import { useWords } from '@/components/lib/use-language';
import type { Sentence, Words } from '@/components/words';
import { foodName } from '@/components/lib/words';
import { Wait } from '@/components/parts/Wait';
import type { City } from '@/contract';

/** For somebody new: the city is all that Genie must know. */
export function CityChips({ busy, wrap = false, onPick }: { busy: boolean; wrap?: boolean; onPick: (city: City) => void }) {
  const { facts, failed, retry } = useChoices();
  const t = useWords();
  if (failed) return <p className="hint" role="alert">{t('I cannot reach the server.')} <button type="button" className="btn bare" onClick={retry}>{t('Try again')}</button></p>;
  if (!facts) return <Wait quiet label={t('Looking up cities')} slowText={t('Still looking up cities, one moment.')} />;
  return (
    <div className={`chips ${wrap ? 'wrap' : ''}`} role="group" aria-label={t('Your city')}>
      {facts?.cities.filter(({ open }) => open > 0).map(({ name, open }) => (
        <button key={name} type="button" className="chip" disabled={busy} onClick={() => onPick(name as City)}>{name} <small>{t.count(open, '{count} open kitchen', '{count} open kitchens')}</small></button>
      ))}
    </div>
  );
}

/** From what the chip means for a search, not from its English label. */
function chipLabel(label: string, { exclude_allergens: foods, max_price: price, max_eta_minutes: minutes }: { exclude_allergens?: string[]; max_price?: number; max_eta_minutes?: number }, t: Words): string {
  if (foods) return t('No {foods}', { foods: foods.map((food) => foodName(food, t)).join(', ') });
  if (price) return t('Under {price}', { price: `₹${price}` });
  return minutes ? t('In {minutes} min', { minutes }) : t(label as Sentence); // Veg, Jain, Spicy, Mild
}

/** Words that fit this person and this city. A chip that would find nothing is not shown, unless it is already pressed. */
export function WishChips() {
  const { draft, chips } = useTheDesk();
  const t = useWords();
  return (
    <div className="chips" role="group" aria-label={t('Add to your sentence')}>
      {(chips.facts?.chips ?? []).filter(({ say, dishes }) => dishes > 0 || hasWords(draft.text, say)).map(({ label, say, rule, dishes }) => (
        <button key={say} type="button" className="chip" aria-pressed={hasWords(draft.text, say)} title={t.count(dishes, '{count} dish fits', '{count} dishes fit')} onClick={() => draft.set(toggleWords(draft.text, say))}>{t.language === 'en' ? label : chipLabel(label, rule, t)}</button>
      ))}
    </div>
  );
}
