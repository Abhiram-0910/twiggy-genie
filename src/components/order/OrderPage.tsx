'use client';

import { useEffect, useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { Frame } from '@/components/frame/Frame';
import { apiFetch } from '@/components/lib/api';
import { hasAccount } from '@/components/lib/identity';
import { useVoice } from '@/components/lib/use-voice';
import { useWords } from '@/components/lib/use-language';
import { readWish } from '@/components/lib/wish';
import { Ask } from './Ask';
import { BillSheet } from './BillSheet';
import { CartSheet } from './CartSheet';
import { RoadSheet } from './RoadSheet';
import { RulesSheet } from './RulesSheet';
import { Say } from './Say';
import { Talk } from './Talk';
import { orderView } from './use-order-view';
import { Work } from './Work';

/** One page from the first word to the delivered order. The parts change, the places stay. */
export function OrderPage() {
  const desk = useTheDesk();
  const t = useWords();
  const { set: setDraft } = desk.draft;
  useEffect(() => {
    const take = () => {
      const wish = readWish(window.location.hash);
      if (!wish) return;
      // Out of the address, so that a reload or a copied link does not bring it back.
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      setDraft(wish, false, true);
    };
    const timer = setTimeout(take, 0);
    window.addEventListener('hashchange', take);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('hashchange', take);
    };
  }, [setDraft]);
  const view = orderView(desk);
  const [cleaned, setCleaned] = useState<{ understood: string; heard: string } | null>(null);
  /** Without the live voice the words become one clean sentence, if he has not sent or changed them by then. On any fault they stay. */
  async function tidy(heard: string) {
    if (!hasAccount(desk.identity)) return;
    const res = await apiFetch<{ understood: string | null }>('/api/voice/clean', { method: 'POST', body: JSON.stringify({ heard }) });
    if (!res.ok || !res.understood || desk.draft.read().text !== heard) return;
    setCleaned({ understood: res.understood, heard });
    desk.draft.set(res.understood, true);
  }
  const voice = useVoice({ answers: desk.answers.language, onTranscript: (heard) => desk.draft.set(heard, true), onEnd: (heard) => void tidy(heard) });
  const { state, bill, order } = view;
  const sheet = view.sheet === 'bill' && bill ? <BillSheet bill={bill} checking={view.checking} asksAgain={state === 'over'} />
    : view.sheet === 'order' && order ? <RoadSheet order={order} onAgain={desk.startOver} />
      : view.sheet === 'cart' && desk.cart.cart ? <CartSheet cart={desk.cart.cart} /> : <RulesSheet />;
  return (
    <Frame
      state={state} light={view.sheet === 'bill' || view.sheet === 'order'} label={t('Rules, bill and order')}
      stage={state === 'ask' ? <Ask /> : state === 'work' ? <Work /> : <Talk view={view} voice={voice} />}
      say={(menu) => <Say menu={menu} small={state !== 'ask'} voice={voice} hasBill={bill !== null} cleaned={cleaned} />}
      sheet={sheet}
    />
  );
}
