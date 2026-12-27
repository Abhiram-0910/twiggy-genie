import Link from 'next/link';
import { nameWords } from '@/components/lib/rule-words';
import { useWords } from '@/components/lib/use-language';
import { many, rupees } from '@/components/lib/words';
import { Sticker } from '@/components/parts/Sticker';
import type { SearchResult } from '@/contract';

/** One row for each kitchen: what it is, whether it is open, and what in it fits this person. */
export function Kitchens({ rows, shown }: { rows: SearchResult['restaurants']; shown: string | null }) {
  const t = useWords();
  return (
    <ul className="columns rows">
      {rows.map((row) => {
        const best = row.dishes[0];
        return (
          <li key={row.restaurant_id}>
            <Link className={`pick-row ${row.is_open ? '' : 'closed'}`} href={`/browse?place=${row.restaurant_id}`} scroll={false} aria-current={row.restaurant_id === shown || undefined}>
              <i className="pic"><Sticker dish={best?.name ?? ''} /></i>
              <span>
                <b>{row.name}</b>
                <small className="soft">{row.cuisine}, rated {row.rating}, {row.distance_km.toFixed(1)} km</small>
                <small className="soft">{row.is_open ? `${many(row.fitting_dishes, 'dish fits', 'dishes fit')} you${best ? `, best rated ${best.name}, ${rupees(best.price)}` : ''}` : `Closed now, open ${row.open_hours}`}</small>
                {row.name_note && <small className="honest-note">{nameWords(row.name_note, t)}</small>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
