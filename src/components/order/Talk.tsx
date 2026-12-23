'use client';

import { useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import type { useVoice } from '@/components/lib/use-voice';
import { many } from '@/components/lib/words';
import { Genie } from '@/components/parts/Genie';
import { Icon, Tick } from '@/components/parts/Icon';
import { DishCard } from './DishCard';
import { NothingFits, Problems } from './Notices';
import type { OrderView } from './use-order-view';
import { useShownDishes } from './use-shown-dishes';

type TalkProps = { view: OrderView; voice: ReturnType<typeof useVoice> };

/** What was said, what Genie answered, what he did for it, and the dishes that fit. */
export function Talk({ view, voice }: TalkProps) {
  const desk = useTheDesk();
  const { turns, hand, cart, chat, send, orders, startOver } = desk;
  const [open, setOpen] = useState(false);
  const { dishes, onBill } = useShownDishes(desk, view.bill);
  const turn = turns.at(-1);
  const answer = turn?.answer;
  const search = answer?.searches.at(-1)?.result;
  const placed = view.state === 'placed';
  const says = hand.says ?? (answer?.text || (placed ? 'Your order is placed.' : !turn && view.bill ? 'Here is the bill. Look at it, then say yes.' : ''));
  const question = answer?.questions.at(-1);
  const checked = search?.counts[0]?.dishes_left;
  const nothing = search?.fitting_dishes === 0 && !view.bill;
  const bare = placed || nothing || dishes.length === 0;
  const alone = bare && says.length < 200; // a long answer needs the place of the figure
  return (
    <section className={`view v-fit ${alone ? 'alone' : ''}`}>
      <div className="talk scroll">
        {open && turns.slice(0, -1).map((old) => <div className="past stack" key={old.id}><p className="me">{old.asked}</p><p className="steps">{old.answer?.text}</p></div>)}
        {turn && !hand.says && <p className="me">{turn.asked}</p>}
        <div className="answer-row">
          <p className="it" aria-live="polite">{says || (chat.isBusy ? 'One moment.' : '')}</p>
          {voice.hasOutput && says && !chat.isBusy && (
            <button type="button" className="btn round" aria-label={voice.speakingId ? 'Stop reading' : 'Read it to me'} onClick={() => voice.toggleSpeaking(turn?.id ?? 'hand', says)}><Icon name={voice.speakingId ? 'stop' : 'sound'} /></button>
          )}
        </div>
        {question?.kind === 'clarify' && !chat.isBusy && (
          <div className="chips wrap">{question.options.map((option) => <button type="button" className="chip" key={option} onClick={() => send(option)}>{option}</button>)}</div>
        )}
        {nothing && <NothingFits result={search} />}
        <Problems />
        {orders.recovered && <p role="status">This order went through although the answer was cut off. It is not ordered twice.</p>}
        <div className="talk-end">
          {answer && answer.steps.length > 0 && (
            <button type="button" className="trace" aria-expanded={open} onClick={() => setOpen(!open)}>
            {checked ? `${many(checked, 'dish', 'dishes')} checked, ${search!.fitting_dishes} fit` : `What I did, ${many(answer.steps.length, 'step')}`}<Icon name="down" />
            </button>
          )}
          {turns.length > 0 && !placed && !chat.isBusy && <button type="button" className="fresh" onClick={startOver}>Start new</button>}
        </div>
        {open && answer && (
          <ul className="steps">
            {answer.steps.map((step, i) => <li key={i}><Tick on={step.state !== 'running'} hot={step.state === 'refused'} /><span>{step.says}</span></li>)}
            {answer.usage && <li><small>{(answer.usage.ms / 1000).toFixed(1)} seconds{answer.usage.rupees !== null && `, ₹${answer.usage.rupees.toFixed(2)} for the thinking`}</small></li>}
          </ul>
        )}
      </div>
      {alone && <Genie className={`after ${placed ? 'comes' : ''}`} happy={placed && view.order?.status !== 'CANCELLED'} />}
      {!bare && (
        <div className="fan" role="group" aria-label="Dishes that fit">
          {dishes.map((dish) => <DishCard key={dish.dish_id} dish={dish} onBill={onBill.has(dish.dish_id)} busy={cart.busy?.dishId === dish.dish_id} onAdd={() => void hand.add(dish)} />)}
        </div>
      )}
    </section>
  );
}
