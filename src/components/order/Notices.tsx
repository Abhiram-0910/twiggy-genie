import Link from 'next/link';
import type { ReactNode } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { clearGuestToken } from '@/components/lib/auth-client';
import { refusalWords } from '@/components/lib/refusal-words';
import { useWords } from '@/components/lib/use-language';
import { ruleWords } from '@/components/lib/rule-words';
import { rupees } from '@/components/lib/words';
import { Button } from '@/components/parts/Button';
import type { SearchResult } from '@/contract';

export const Notice = ({ title, children, alert = false }: { title: string; children: ReactNode; alert?: boolean }) => (
  <div className="notice" role={alert ? 'alert' : undefined}><b>{title}</b>{children}</div>
);

/** Nothing is left: which rule took the last dishes, and the nearest safe dish. Diet and allergens are never loosened. */
export function NothingFits({ result }: { result: SearchResult }) {
  const { hand, cart } = useTheDesk();
  const t = useWords();
  const { nearest_miss: near, removed_last_dishes, counts, city } = result;
  const last = counts.find(({ rule }) => rule === removed_last_dishes);
  return (
    <Notice title={t('Nothing in {city} fits every rule', { city })}>
      {last && <p>{t('The last dishes went with “{rule}”.', { rule: ruleWords(last, t).label })}</p>}
      {near && (
        <>
          <p>{t('The closest safe dish is {dish} from {place}, {price}, {minutes} min.', { dish: near.dish.name, place: near.restaurant.name, price: rupees(near.dish.price), minutes: near.dish.eta_minutes })} {t.language !== 'en' ? t('It breaks one of your other wishes.') : near.breaks.map(({ wanted, actual }) => `You said ${wanted.charAt(0).toLowerCase()}${wanted.slice(1)}, and this one is ${actual}.`).join(' ')}</p>
          <div className="actions"><Button className="firm" busy={cart.busy?.dishId === near.dish.dish_id} onClick={() => void hand.add(near.dish)}>{t('Take it anyway')}</Button></div>
        </>
      )}
    </Notice>
  );
}

/** An ended login has one way on: a new one. A guest starts again with a city. */
export function LoginEnded() {
  const { identity } = useTheDesk();
  const t = useWords();
  return (
    <Notice title={t('Your login has ended')} alert>
      <p>{identity.kind === 'guest' ? t('Guests stay for a limited time. Choose your city again and go on.') : t('Your rules and orders are still there.')}</p>
      <div className="actions">{identity.kind === 'guest' ? <Button className="firm" onClick={clearGuestToken}>{t('Start again')}</Button> : <Link className="btn firm" href="/login">{t('Log in')}</Link>}</div>
    </Notice>
  );
}

/** What the server refused, and the one question before a cart is replaced. */
export function CartProblems() {
  const { cart, hand, group } = useTheDesk();
  const t = useWords();
  const { swap, refusal } = cart;
  const inGroup = group.group !== null && refusal?.code === 'OTHER_RESTAURANT_IN_CART';
  return (swap && !inGroup ? (
        <Notice title={t('One kitchen for each order')} alert>
          <p>{t('Your cart holds dishes from {place}. {dish} comes from a different one.', { place: cart.cart?.restaurant?.name ?? t('another kitchen'), dish: swap.name })}</p>
          <div className="actions">
            <Button className="firm" busy={cart.busy?.what === 'add'} onClick={() => void hand.add(swap, { quantity: swap.quantity, replace: true })}>{t('Replace the cart')}</Button>
            <Button onClick={cart.dismiss}>{t('Keep it')}</Button>
          </div>
        </Notice>
      ) : refusal && <Notice title={t('Not possible')} alert><p>{refusalWords(refusal, t)}</p><div className="actions">{inGroup && <Link className="btn firm" href="/group">{t('To the group')}</Link>}<Button onClick={cart.dismiss}>{t('All right')}</Button></div></Notice>);
}

/** Everything that can go wrong on this page, each with one next step. */
export function Problems() {
  const { chat, cart, hand, account, turns, dropNote, retry, gone } = useTheDesk();
  const t = useWords();
  const failed = turns.at(-1)?.answer?.errors.at(-1);
  const http = chat.parsedHttpError;
  const { refusal, problem } = cart;
  if ([account.problem?.code, problem?.code, http?.code, refusal?.code].includes('UNAUTHENTICATED')) return <LoginEnded />;
  return (
    <>
      {account.problem?.code === 'TEMPORARY_ERROR' && (
        <Notice title={t('I cannot reach the server')} alert><p>{t('Your cart and your orders are safe there.')}</p><div className="actions"><Button className="firm" onClick={() => { void account.load(); void cart.load(); }}>{t('Try again')}</Button></div></Notice>
      )}
      {dropNote && <Notice title={t('Not sent twice')} alert><p>{t(dropNote)}</p></Notice>}
      {chat.error && (
        <Notice title={t(http ? 'That did not work' : 'The connection broke')} alert>
          <p>{http ? refusalWords(http, t) : t('The answer was cut off. I look what the server has done before I send anything again.')}</p>
          {chat.canRetryHttp && <div className="actions"><Button className="firm" onClick={() => void retry()}>{t('Try again')}</Button></div>}
        </Notice>
      )}
      {failed && !chat.isBusy && !dropNote && (
        <Notice title={t(failed.code === 'MODEL_UNAVAILABLE' ? 'I cannot think right now' : failed.code === 'DAILY_LIMIT' ? 'That was a lot for one day' : 'I had to stop')} alert>
          <p>{failed.message}</p>
          <div className="actions">
            {failed.can_retry && <Button className="firm" onClick={() => void retry()}>{t('Try again')}</Button>}
            <Link className={failed.can_retry ? 'btn' : 'btn firm'} href="/browse">{t('Pick by hand')}</Link>
          </div>
        </Notice>
      )}
      <CartProblems />
      {gone && !refusal && !chat.isBusy && cart.cart && cart.cart.items.length > 0 && !hand.held && (
        <Notice title={t(gone === 'expired' ? 'That bill is too old' : 'The cart has changed')}><p>{t(gone === 'expired' ? 'Prices and kitchens can change, so a bill counts only for a short time. Get a new one, nothing is ordered yet.' : 'The bill no longer shows what is in the cart. Get a new one, nothing is ordered yet.')}</p></Notice>
      )}
    </>
  );
}
