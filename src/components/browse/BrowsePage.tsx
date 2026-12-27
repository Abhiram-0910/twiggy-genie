'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { Frame } from '@/components/frame/Frame';
import { useGate } from '@/components/frame/use-gate';
import { refusalWords } from '@/components/lib/refusal-words';
import { whyWords } from '@/components/lib/rule-words';
import { useWords } from '@/components/lib/use-language';
import { LoginEnded, Notice } from '@/components/order/Notices';
import { Button } from '@/components/parts/Button';
import { Wait } from '@/components/parts/Wait';
import { Filters } from './Filters';
import { Kitchens } from './Kitchens';
import { MenuSheet } from './MenuSheet';
import { type Filters as Values, useBrowse } from './use-browse';

/** The city by hand: kitchens on the stage, one menu in the sheet. On a phone they take turns. */
export function BrowsePage() {
  const { account, asked } = useTheDesk();
  const t = useWords();
  const gate = useGate('Look around');
  const place = useSearchParams().get('place');
  const [filters, setFilters] = useState<Values>({});
  const city = account.profile?.city;
  const { result, limits, problem, retry } = useBrowse(Boolean(city), filters, asked);
  if (gate) return gate;

  const rows = result?.restaurants ?? [];
  const shown = place ?? rows[0]?.restaurant_id ?? null;
  const trouble = problem ?? account.problem;
  const open = rows.filter((row) => row.is_open).length;
  return (
    <Frame
      turns={place ? 'detail' : 'list'} label="Menu"
      stage={(
        <section className="view page">
          <h1 className="big">{city ? `Eat in ${city}` : 'Look around'}</h1>
          {city && <Filters city={city} values={filters} limits={limits} onChange={setFilters} />}
          {result && !trouble && <p className="soft" role="status">{open} open, {rows.length - open} closed, {result.fitting_dishes} dishes fit you</p>}
          {result && !trouble && rows[0]?.why && (
            <p className="honest-why soft">
              <span>{whyWords(rows[0].why, t)}</span>
              <Link className="quiet-link" href="/ranking">{t('How ranking works')}</Link>
            </p>
          )}
          <div className="scroll">
            {trouble ? (
              trouble.code === 'UNAUTHENTICATED' ? <LoginEnded />
                : <Notice title="The kitchens did not load" alert><p>{refusalWords(trouble)}</p><div className="actions"><Button className="firm" onClick={() => { retry(); void account.load(); }}>Try again</Button></div></Notice>
            ) : !result ? <Wait label="Looking at every kitchen" slowText="Still looking at the kitchens, one moment." />
              : rows.length ? <Kitchens rows={rows} shown={shown} />
                : <Notice title="Nothing fits these filters"><p>Your diet and allergens always apply. Price, time, rating and cuisine you can change.</p><div className="actions"><Button className="firm" onClick={() => setFilters({})}>Clear the filters</Button></div></Notice>}
          </div>
        </section>
      )}
      sheet={shown ? <MenuSheet restaurantId={shown} /> : <div className="part"><h2>Menu</h2><p className="soft">Pick a kitchen and its dishes stand here, each marked for you.</p></div>}
    />
  );
}
