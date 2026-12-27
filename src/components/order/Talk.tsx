'use client';

import { useEffect, useRef, useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { billWords } from '@/components/lib/use-hand';
import type { useVoice } from '@/components/lib/use-voice';
import { useWords } from '@/components/lib/use-language';
import { langOf, type Sentence } from '@/components/words';
import { Genie } from '@/components/parts/Genie';
import { Icon } from '@/components/parts/Icon';
import { OrderMap } from '@/components/track/OrderMap';
import { useTrack } from '@/components/track/use-track';
import { DishCard } from './DishCard';
import { NothingFits, Problems } from './Notices';
import { Steps } from './Steps';
import type { OrderView } from './use-order-view';
import { useShownDishes } from './use-shown-dishes';

const NO_END: Sentence = 'That answer did not reach its end. Check your cart and your orders before you send it again.';

/** No bill, order or end of an answer stands there without a sentence. A notice on the stage says it already. */
function withoutWords({ turns, chat, cart, gone, dropNote }: ReturnType<typeof useTheDesk>, { state, bill }: OrderView): Sentence | '' {
  if (state === 'placed') return 'Your order is placed.';
  if (state === 'over') return 'Nothing is ordered yet. Please look at the total once more.';
  if (bill) return 'Here is the bill. Look at it, then say yes.';
  const told = !turns.length || chat.error || dropNote || gone || cart.refusal || cart.swap || turns.at(-1)?.answer?.errors.length;
  return told ? '' : NO_END;
}

/** Without marks and capitals, so that a comma more is no difference. */
const plainWords = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

type TalkProps = { view: OrderView; voice: ReturnType<typeof useVoice> };

/** What was said, what Genie answered, what he did for it, and the dishes that fit. */
export function Talk({ view, voice }: TalkProps) {
  const desk = useTheDesk();
  const { turns, hand, cart, chat, send, orders, startOver, lastHeard, shownFor, answers, voice: live } = desk;
  const t = useWords();
  const [open, setOpen] = useState(false);
  const [expandedTurn, setExpandedTurn] = useState<string | null>(null);
  const [clipped, setClipped] = useState(false);
  const talkRef = useRef<HTMLDivElement>(null);
  const { dishes, onBill } = useShownDishes(desk, view.bill);
  const turn = turns.at(-1);
  const answer = turn?.answer;
  const search = answer?.searches.at(-1)?.result;
  const placed = view.state === 'placed';
  const trackOrder = placed && view.order && view.order.status !== 'CANCELLED' ? view.order : null;
  const trackState = useTrack(trackOrder);
  const hasMap = Boolean(trackOrder && trackState.track?.places && trackState.track.status !== 'CANCELLED');
  const byHand = hand.says !== null;
  // The server explains an answer that the model broke off. This one was lost on its way, or stopped by the user.
  const said = answer?.half && !chat.isBusy && !chat.error ? `${answer.text}\n${t(NO_END)}` : answer?.text;
  const says = !byHand ? said || (chat.isBusy ? '' : t.any(withoutWords(desk, view)))
    : view.bill && !view.checking ? `${hand.says} ${billWords(view.bill.receipt, view.state === 'over', t)}`.trim() : hand.says!.trim();
  const question = answer?.questions.at(-1);
  const checked = search?.counts[0]?.dishes_left;
  const nothing = search?.fitting_dishes === 0 && !view.bill;
  const bare = placed || nothing || dishes.length === 0;
  const alone = bare && says.length < 200 && !open && !hasMap; // a long answer, steps or the map take the place of the figure
  const turnKey = `${turn?.id ?? 'hand'}:${says.length}`;
  const expanded = expandedTurn === turnKey;
  const hasSteps = Boolean(answer && answer.steps.length > 0);
  const hasFresh = turns.length > 0 && !placed && !chat.isBusy;

  useEffect(() => {
    const el = talkRef.current;
    if (!el) return;
    const measure = () => setClipped(!expanded && el.scrollHeight > el.clientHeight + 2);
    const frame = requestAnimationFrame(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [says, open, expanded, bare]);

  const settledAnnouncement = chat.isBusy || cart.busy ? '' : (byHand && view.bill ? hand.says ?? '' : says);

  return (
    <section className={`view v-fit ${alone ? 'alone' : ''}`} data-expanded={expanded || undefined} data-clipped={clipped || undefined}>
      <p className="vh" role="status" aria-live="polite" aria-atomic="true" lang={langOf(settledAnnouncement)}>{settledAnnouncement}</p>
      <div className="talk scroll" id="full-answer" ref={talkRef}>
        {open && turns.slice(0, -1).map((old) => <div className="past stack" key={old.id}><p className="me">{shownFor[old.asked] ?? old.asked}</p><p className="steps" lang={langOf(old.answer?.text ?? '')}>{old.answer?.text}</p></div>)}
        {turn && !byHand && (
          <div className="said" data-spoken={lastHeard?.understood === turn.asked || undefined}>
            <p className="me" lang={langOf(shownFor[turn.asked] ?? turn.asked)}>{shownFor[turn.asked] ?? turn.asked}</p>
            {answers.language === 'en' && lastHeard?.understood === turn.asked && plainWords(lastHeard.shown) !== plainWords(turn.asked) && <p className="steps" lang="en">{turn.asked}</p>}
            {lastHeard?.understood === turn.asked && lastHeard.heard && plainWords(lastHeard.heard) !== plainWords(lastHeard.shown) && (
              <details className="heard"><summary>{t('What I heard')}</summary><p>{lastHeard.heard}</p></details>
            )}
          </div>
        )}
        <div className="answer-row">
          <p className="it" lang={langOf(says)}>{says || (chat.isBusy || cart.busy ? t('One moment.') : '')}</p>
          {voice.hasOutput && !live.on && says && !chat.isBusy && (
            <button type="button" className="btn round" aria-label={t(voice.speakingId ? 'Stop reading' : 'Read it to me')} onClick={() => voice.toggleSpeaking(turn?.id ?? 'hand', says)}><Icon name={voice.speakingId ? 'stop' : 'sound'} /></button>
          )}
        </div>
        {question?.kind === 'clarify' && question.options.length > 0 && !chat.isBusy && (
          <div className="chips wrap">{question.options.map((option) => <button type="button" className="chip" key={option} onClick={() => send(option)}>{option}</button>)}</div>
        )}
        {nothing && <NothingFits result={search} />}
        <Problems />
        {orders.recovered && <p role="status">{t('This order went through although the answer was cut off. It is not ordered twice.')}</p>}
        {open && answer && (
          <Steps steps={answer.steps} usage={answer.usage} />
        )}
      </div>
      {(clipped || expanded || hasSteps || hasFresh) && (
        <div className="talk-end">
          {(clipped || expanded) && (
            <button type="button" className="read-all" aria-expanded={expanded} aria-controls="full-answer" onClick={() => setExpandedTurn(expanded ? null : turnKey)}>
              {t(expanded ? 'Show dishes' : 'Read all')}
            </button>
          )}
          {hasSteps && (
            <button type="button" className="trace" aria-expanded={open} onClick={() => setOpen(!open)}>
              {checked ? t(checked === 1 ? '{checked} dish checked, {fit} fit' : '{checked} dishes checked, {fit} fit', { checked: checked.toLocaleString('en-IN'), fit: search!.fitting_dishes }) : t.count(answer!.steps.length, 'What I did, {count} step', 'What I did, {count} steps')}<Icon name="down" />
            </button>
          )}
          {hasFresh && <button type="button" className="fresh" onClick={startOver}>{t('Start new')}</button>}
        </div>
      )}
      {alone && <Genie className={`after ${placed ? 'comes' : ''}`} happy={placed && view.order?.status !== 'CANCELLED'} />}
      {hasMap && trackOrder && <OrderMap order={trackOrder} trackState={trackState} />}
      {!bare && !expanded && (
        <div className="fan" role="group" aria-label={t('Dishes that fit')}>
          {dishes.map((dish) => <DishCard key={dish.dish_id} dish={dish} onBill={onBill.has(dish.dish_id)} busy={cart.busy?.dishId === dish.dish_id} onAdd={() => void hand.add(dish)} />)}
        </div>
      )}
    </section>
  );
}
