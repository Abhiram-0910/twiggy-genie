'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { MenuRows } from '@/components/browse/MenuRows';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { Frame } from '@/components/frame/Frame';
import { refusalWords } from '@/components/lib/refusal-words';
import { isFriendLine } from '@/components/lib/till-state';
import { useMenu } from '@/components/lib/use-menu';
import { clockTime, MEAL_WORDS } from '@/components/lib/words';
import { CartProblems, Notice } from '@/components/order/Notices';
import { Button } from '@/components/parts/Button';
import { GROUP_HOURS, type HostGroup as Group, MAX_FRIENDS } from '@/contract';
import { People } from './People';

/** The link opens the group of this one order. The part after # never reaches a server log. */
function InviteLink({ token }: { token: string }) {
  const link = `${window.location.origin}/group#${token}`;
  const [copied, setCopied] = useState<boolean | null>(null);
  const copy = () => navigator.clipboard.writeText(link).then(() => setCopied(true), () => setCopied(false));
  return (
    <>
      <div className="code"><code>{link}</code><Button onClick={() => void copy()}>{copied ? 'Copied' : 'Copy'}</Button>
        {'share' in navigator && <Button className="firm" onClick={() => void navigator.share({ title: 'Order with me', url: link }).catch(() => undefined)}>Share</Button>}
      </div>
      {copied === false && <p className="f-problem" role="alert">The browser did not let me copy. Mark the link and copy it by hand.</p>}
    </>
  );
}

/** The open group: the link, the menu of the one kitchen, and everybody's dishes. */
export function HostGroup({ open }: { open: Group }) {
  const { group, cart, hand } = useTheDesk();
  const { menu } = useMenu(open.restaurant.restaurant_id);
  const router = useRouter();
  const [ending, setEnding] = useState(false);
  const own = Object.fromEntries((cart.cart?.items ?? []).filter(({ name }) => !isFriendLine(name)).map(({ dish_id, quantity }) => [dish_id, quantity]));
  const friends = open.people.length - 1;
  async function showBill() {
    router.push('/');
    await hand.lookAgain();
  }
  return (
    <Frame
      label="Who ordered what"
      stage={(
        <section className="view page">
          <h1 className="big">{open.restaurant.name}</h1>
          <p className="lead">{friends ? `${friends === 1 ? 'One friend is' : `${friends} friends are`} with you.` : 'Send the link. Each friend sees this menu with their own rules.'} Open until {clockTime(open.expires_at)}.</p>
          {group.token ? <InviteLink token={group.token} />
            : <div className="actions"><Button className="firm" busy={group.busy === 'link'} onClick={() => void group.open()}>Get a new link</Button><span className="soft">The old link stops, friends who are in stay in.</span></div>}
          {group.refusal && <p className="f-problem" role="alert">{refusalWords(group.refusal)}</p>}
          <CartProblems />
          <div className="scroll columns">
            {menu && <MenuRows dishes={menu.dishes} counts={own} busyId={cart.busy?.dishId} onChange={(dish, quantity) => void (own[dish.dish_id] ? hand.change(dish, quantity, { bill: false }) : hand.add(dish, { bill: false })).then(() => group.load())} />}
          </div>
        </section>
      )}
      sheet={(
        <div className="part">
          <People people={open.people} you={0} total={open.total} busy={group.busy} onRemove={(friend) => void group.remove(friend).then(() => cart.load())} />
          <div className="foot">
            {ending ? (
              <div className="two"><Button onClick={() => setEnding(false)}>Keep it</Button><Button className="firm" busy={group.busy === 'end'} onClick={() => void group.end().then(() => { setEnding(false); void cart.load(); })}>Close the group</Button></div>
            ) : (
              <><Button className="firm wide" disabled={!open.total || cart.busy !== null} onClick={() => void showBill()}>Show the bill for everyone</Button><Button className="wide" onClick={() => setEnding(true)}>Close the group</Button></>
            )}
          </div>
        </div>
      )}
    />
  );
}

/** No group yet. A group belongs to one kitchen, so it needs a first dish. */
export function StartGroup() {
  const { cart, account, group, hand } = useTheDesk();
  const now = cart.cart;
  const place = now?.items.length ? now.restaurant : null;
  const ideas = account.suggestions?.now.dishes ?? [];
  return (
    <Frame
      label="Dishes for now"
      stage={(
        <section className="view page">
          <h1 className="big">One order, many plates</h1>
          <p className="lead">Everybody picks for themselves, with their own diet and allergies. You see one bill and say yes once.</p>
          <ol className="steps-list scroll">
            <li><span>{place ? <>You start with <b>{place.name}</b>.</> : 'Put your own first dish in the cart. It decides the kitchen.'}</span></li>
            <li><span>You get a link for up to {MAX_FRIENDS} friends. It works for {GROUP_HOURS} hours, and nobody needs an account.</span></li>
            <li><span>Each friend sees the menu with their own rules. A dish that is not for them cannot be picked.</span></li>
            <li><span>You look at the bill and order for everyone.</span></li>
          </ol>
          {group.refusal && <p className="f-problem" role="alert">{refusalWords(group.refusal)}</p>}
          <div className="actions" style={{ paddingBottom: '.75rem' }}>
            {place ? <Button className="firm" busy={group.busy === 'link'} onClick={() => void group.open()}>Open the group and get the link</Button> : <Link className="btn firm" href="/browse">Choose a kitchen</Link>}
            {place && <Link className="btn" href={`/browse?place=${place.restaurant_id}`}>See its menu</Link>}
          </div>
        </section>
      )}
      sheet={(
        <div className="part">
          <h2>{place ? 'Your dishes' : `Good for ${account.suggestions ? MEAL_WORDS[account.suggestions.now.meal] : 'now'}`}</h2>
          <CartProblems />
          <div className="scroll">
            {place ? now!.items.map((line) => <div className="who" key={line.dish_id}><div><b>{line.name}</b><p className="soft">{line.quantity} in your cart</p></div></div>)
              : <MenuRows dishes={ideas.map(({ dish }) => ({ ...dish, allowed: true, why: '' }))} counts={{}} busyId={cart.busy?.dishId} onChange={(dish) => void hand.add(dish, { bill: false })} />}
          </div>
          {!place && account.suggestions && !ideas.length && <Notice title="Nothing right now"><p>No open kitchen has a dish for your rules at this hour.</p></Notice>}
        </div>
      )}
    />
  );
}
