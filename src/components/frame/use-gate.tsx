'use client';

import type { ReactNode } from 'react';
import { useWords } from '@/components/lib/use-language';
import type { Sentence } from '@/components/words';
import { LoginEnded, Notice } from '@/components/order/Notices';
import { StartWithCity } from '@/components/order/StartWithCity';
import { Button } from '@/components/parts/Button';
import { Genie } from '@/components/parts/Genie';
import { useTheDesk } from './DeskProvider';
import { Frame } from './Frame';
import { needsCity } from './use-enter';

/** What stands in front of a page that needs to know somebody: the question for the city, an ended login, or that nobody answers. */
export function useGate(title: Sentence): ReactNode {
  const desk = useTheDesk();
  const t = useWords();
  if (needsCity(desk)) return <StartWithCity title={t(title)} />;
  const ended = desk.account.problem?.code === 'UNAUTHENTICATED';
  if (desk.identity.kind !== 'offline' && !ended) return null;
  return (
    <Frame
      label={t('What now')} turns="list" sheet={<div className="part"><h2>{t('Nothing was ordered by this')}</h2><p className="soft">{t('An order is placed only after your own yes. Your rules, your cart and your orders are kept on the server.')}</p></div>}
      stage={<section className="view page"><h1 className="big">{t(title)}</h1>{ended ? <LoginEnded /> : <Notice title={t('I cannot reach the server')} alert><p>{t('Check your connection.')}</p><div className="actions"><Button className="firm" onClick={() => window.location.reload()}>{t('Try again')}</Button></div></Notice>}<Genie className="after" /></section>}
    />
  );
}
