'use client';

import type { ReactNode } from 'react';
import { LoginEnded, Notice } from '@/components/order/Notices';
import { StartWithCity } from '@/components/order/StartWithCity';
import { Button } from '@/components/parts/Button';
import { Genie } from '@/components/parts/Genie';
import { useTheDesk } from './DeskProvider';
import { Frame } from './Frame';
import { needsCity } from './use-enter';

/** What stands in front of a page that needs to know somebody: the question for the city, an ended login, or that nobody answers. */
export function useGate(title: string): ReactNode {
  const desk = useTheDesk();
  if (needsCity(desk)) return <StartWithCity title={title} />;
  const ended = desk.account.problem?.code === 'UNAUTHENTICATED';
  if (desk.identity.kind !== 'offline' && !ended) return null;
  return (
    <Frame
      label="What now" turns="list" sheet={<div className="part"><h2>Nothing was ordered by this</h2><p className="soft">An order is placed only after your own yes. Your rules, your cart and your orders are kept on the server.</p></div>}
      stage={<section className="view page"><h1 className="big">{title}</h1>{ended ? <LoginEnded /> : <Notice title="I cannot reach the server" alert><p>Check your connection.</p><div className="actions"><Button className="firm" onClick={() => window.location.reload()}>Try again</Button></div></Notice>}<Genie className="after" /></section>}
    />
  );
}
