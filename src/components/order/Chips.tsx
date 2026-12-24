'use client';

import { useTheDesk } from '@/components/frame/DeskProvider';
import { hasWords, toggleWords } from '@/components/lib/rule-rows';
import { useChoices } from '@/components/lib/use-choices';
import { many } from '@/components/lib/words';
import { Wait } from '@/components/parts/Wait';
import type { City } from '@/contract';

/** For somebody new: the city is all that Genie must know. */
export function CityChips({ busy, wrap = false, onPick }: { busy: boolean; wrap?: boolean; onPick: (city: City) => void }) {
  const { facts, failed, retry } = useChoices();
  if (failed) return <p className="hint" role="alert">I cannot reach the server. <button type="button" className="btn bare" onClick={retry}>Try again</button></p>;
  if (!facts) return <Wait quiet label="Looking up cities" slowText="Still looking up cities, one moment." />;
  return (
    <div className={`chips ${wrap ? 'wrap' : ''}`} role="group" aria-label="Your city">
      {facts?.cities.filter(({ open }) => open > 0).map(({ name, open }) => (
        <button key={name} type="button" className="chip" disabled={busy} onClick={() => onPick(name as City)}>{name} <small>{many(open, 'open kitchen')}</small></button>
      ))}
    </div>
  );
}

/** Words that fit this person and this city. A chip that would find nothing is not shown, unless it is already pressed. */
export function WishChips() {
  const { draft, chips } = useTheDesk();
  return (
    <div className="chips" role="group" aria-label="Add to your sentence">
      {(chips.facts?.chips ?? []).filter(({ say, dishes }) => dishes > 0 || hasWords(draft.text, say)).map(({ label, say, dishes }) => (
        <button key={say} type="button" className="chip" aria-pressed={hasWords(draft.text, say)} title={many(dishes, 'dish fits', 'dishes fit')} onClick={() => draft.set(toggleWords(draft.text, say))}>{label}</button>
      ))}
    </div>
  );
}
