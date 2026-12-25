'use client';

import { type ReactNode, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useWords } from '@/components/lib/use-language';
import { Nav } from './Nav';

type FrameProps = {
  /** Only the order page has one: what is going on, so that the frame knows which part needs the room on a phone. */
  state?: 'ask' | 'work' | 'talk' | 'fit' | 'over' | 'placed';
  /** On a phone a list and its detail take turns. */
  turns?: 'list' | 'detail';
  /** On a phone stage and sheet are one long page. For forms and records, where nothing has to stay in view. */
  long?: boolean;
  stage: ReactNode;
  /** The field. It gets the button that opens the pages on a phone. */
  say?: (menu: ReactNode) => ReactNode;
  sheet: ReactNode;
  /** Bright only for a bill and a running order. */
  light?: boolean;
  label: string;
};

/** Navigation, stage, field and sheet. frame.css alone decides where they stand. */
export function Frame({ state, turns, long, stage, say, sheet, light = false, label }: FrameProps) {
  const here = usePathname();
  const t = useWords();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const place = `${here} ${state}`;
  const open = openOn === place;
  const menu = (
    <button type="button" className="btn round menu" aria-label={t('Pages')} aria-expanded={open} aria-controls="pages" onClick={() => setOpenOn(open ? null : place)}><i /><i /></button>
  );
  return (
    <div className="app" data-say={say ? '' : undefined} data-s={state} data-turns={turns} data-long={long || undefined}>
      <a className="btn firm skip" href="#stage">{t('Skip to content')}</a>
      <Nav open={open} />
      <main className="stage" id="stage" tabIndex={-1}>{stage}</main>
      {say?.(menu)}
      <aside className={`sheet ${light ? 'paper' : 'night'}`} data-light={light} aria-label={label}>{sheet}</aside>
    </div>
  );
}
