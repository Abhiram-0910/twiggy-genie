import Link from 'next/link';
import type { ReactNode } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { clearGuestToken } from '@/components/lib/auth-client';
import { refusalWords } from '@/components/lib/refusal-words';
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
  const { nearest_miss: near, removed_last_dishes, counts, city } = result;
  const last = counts.find(({ rule }) => rule === removed_last_dishes);
  return (
    <Notice title={`Nothing in ${city} fits every rule`}>
      {last && <p>The last dishes went with “{ruleWords(last).label}”.</p>}
      {near && (
        <>
          <p>The closest safe dish is {near.dish.name} from {near.restaurant.name}, {rupees(near.dish.price)}, {near.dish.eta_minutes} min. {near.breaks.map(({ wanted, actual }) => `You said ${wanted.charAt(0).toLowerCase()}${wanted.slice(1)}, and this one is ${actual}.`).join(' ')}</p>
          <div className="actions"><Button className="firm" busy={cart.busy?.dishId === near.dish.dish_id} onClick={() => void hand.add(near.dish)}>Take it anyway</Button></div>
        </>
      )}
    </Notice>
  );
}

/** An ended login has one way on: a new one. A guest starts again with a city. */
export function LoginEnded() {
  const { identity } = useTheDesk();
  return (
    <Notice title="Your login has ended" alert>
      <p>{identity.kind === 'guest' ? 'Guests stay for a limited time. Choose your city again and go on.' : 'Your rules and orders are still there.'}</p>
      <div className="actions">{identity.kind === 'guest' ? <Button className="firm" onClick={clearGuestToken}>Start again</Button> : <Link className="btn firm" href="/login">Log in</Link>}</div>
    </Notice>
  );
}

/** What the server refused, and the one question before a cart is replaced. */
export function CartProblems() {
  const { cart, hand, group } = useTheDesk();
  const { swap, refusal } = cart;
  const inGroup = group.group !== null && refusal?.code === 'OTHER_RESTAURANT_IN_CART';
  return (swap && !inGroup ? (
        <Notice title="One kitchen for each order" alert>
          <p>Your cart holds dishes from {cart.cart?.restaurant?.name ?? 'another kitchen'}. {swap.name} comes from a different one.</p>
          <div className="actions">
            <Button className="firm" busy={cart.busy?.what === 'add'} onClick={() => void hand.add(swap, { quantity: swap.quantity, replace: true })}>Replace the cart</Button>
            <Button onClick={cart.dismiss}>Keep it</Button>
          </div>
        </Notice>
      ) : refusal && <Notice title="Not possible" alert><p>{refusalWords(refusal)}</p><div className="actions">{inGroup && <Link className="btn firm" href="/group">To the group</Link>}<Button onClick={cart.dismiss}>All right</Button></div></Notice>);
}

/** Everything that can go wrong on this page, each with one next step. */
export function Problems() {
  const { chat, cart, hand, account, turns, dropNote, retry, gone } = useTheDesk();
  const failed = turns.at(-1)?.answer?.errors.at(-1);
  const http = chat.parsedHttpError;
  const { refusal, problem } = cart;
  if ([account.problem?.code, problem?.code, http?.code, refusal?.code].includes('UNAUTHENTICATED')) return <LoginEnded />;
  return (
    <>
      {account.problem?.code === 'TEMPORARY_ERROR' && (
        <Notice title="I cannot reach the server" alert><p>Your cart and your orders are safe there.</p><div className="actions"><Button className="firm" onClick={() => { void account.load(); void cart.load(); }}>Try again</Button></div></Notice>
      )}
      {dropNote && <Notice title="Not sent twice" alert><p>{dropNote}</p></Notice>}
      {chat.error && (
        <Notice title={http ? 'That did not work' : 'The connection broke'} alert>
          <p>{http ? refusalWords(http) : 'The answer was cut off. I look what the server has done before I send anything again.'}</p>
          {chat.canRetryHttp && <div className="actions"><Button className="firm" onClick={() => void retry()}>Try again</Button></div>}
        </Notice>
      )}
      {failed && !chat.isBusy && (
        <Notice title={failed.code === 'MODEL_UNAVAILABLE' ? 'I cannot think right now' : failed.code === 'DAILY_LIMIT' ? 'That was a lot for one day' : 'I had to stop'} alert>
          <p>{failed.message}</p>
          <div className="actions">
            {failed.can_retry && <Button className="firm" onClick={() => void chat.retryLast()}>Try again</Button>}
            <Link className={failed.can_retry ? 'btn' : 'btn firm'} href="/browse">Pick by hand</Link>
          </div>
        </Notice>
      )}
      <CartProblems />
      {gone && !refusal && !chat.isBusy && cart.cart && cart.cart.items.length > 0 && !hand.held && (
        <Notice title={gone === 'expired' ? 'That bill is too old' : 'The cart has changed'}><p>{gone === 'expired' ? 'Prices and kitchens can change, so a bill counts only for a short time.' : 'The bill no longer shows what is in the cart.'} Get a new one, nothing is ordered yet.</p></Notice>
      )}
    </>
  );
}
