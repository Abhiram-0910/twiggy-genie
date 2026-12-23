'use client';

import type { ReactNode } from 'react';
import { Notice } from '@/components/order/Notices';
import { StartWithCity } from '@/components/order/StartWithCity';
import { Button } from '@/components/parts/Button';
import { useTheDesk } from './DeskProvider';
import { Frame } from './Frame';
import { needsCity } from './use-enter';

/** What stands in front of a page that needs to know somebody: the question for the city, or that nobody answers. */
export function useGate(title: string): ReactNode {
  const desk = useTheDesk();
  if (needsCity(desk)) return <StartWithCity title={title} />;
  if (desk.identity.kind !== 'offline') return null;
  return (
    <Frame
      label="What now" sheet={<div className="part"><h2>Nothing is lost</h2><p className="soft">Your rules, your cart and your orders are on the server.</p></div>}
      stage={<section className="view page"><h1 className="big">{title}</h1><Notice title="I cannot reach the server" alert><p>Check your connection.</p><div className="actions"><Button className="firm" onClick={() => window.location.reload()}>Try again</Button></div></Notice></section>}
    />
  );
}
