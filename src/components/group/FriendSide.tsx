'use client';

import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { MenuRows } from '@/components/browse/MenuRows';
import { Frame } from '@/components/frame/Frame';
import { refusalWords } from '@/components/lib/refusal-words';
import type { Friend } from '@/components/lib/use-friend';
import { clockTime } from '@/components/lib/words';
import { Notice } from '@/components/order/Notices';
import { Button } from '@/components/parts/Button';
import { Genie } from '@/components/parts/Genie';
import { type EatingRules, RulePicker, wordsOf } from '@/components/parts/RulePicker';
import { Wait } from '@/components/parts/Wait';
import { People } from './People';

/** The way in: a name and the own rules. They belong to this one order only. */
export function JoinGroup({ friend }: { friend: Friend }) {
  const [name, setName] = useState('');
  const [rules, setRules] = useState<EatingRules>({ diet: 'nonveg', allergens: [], words: '' });
  const [busy, setBusy] = useState(false);
  const { invite, refusal, other } = friend;
  if (!invite) return null;
  const { restaurant, expires_at } = invite;
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    await friend.join({ name: name.trim(), diet: rules.diet, allergens: [...rules.allergens, ...wordsOf(rules.words)] });
    setBusy(false);
  }
  return (
    <Frame
      label="Join the group" long
      stage={(
        <section className="view page">
          <h1 className="big">What do you eat?</h1>
          <div className="scroll"><RulePicker city={restaurant.city} value={rules} onChange={setRules} /></div>
        </section>
      )}
      sheet={(
        <form className="part" onSubmit={(event) => void submit(event)}>
          <h2>A friend orders at {restaurant.name}</h2>
          <p className="soft">{restaurant.cuisine}, rated {restaurant.rating}. You can join until {clockTime(expires_at)}.</p>
          <div className="f"><input id="friend" enterKeyHint="done" autoComplete="given-name" required maxLength={40} placeholder=" " value={name} onChange={(event) => setName(event.target.value)} /><label htmlFor="friend">Your name</label></div>
          <p className="soft extra" style={{ marginTop: '.75rem' }}>Your friend sees your name, your rules and your dishes. You see no address and pay nothing here.</p>
          {refusal && <p className="f-problem" role="alert">{refusalWords(refusal)}</p>}
          {other && <Notice title="You are already in a group"><p>To join this one you leave the other one on this screen.</p><div className="actions"><Button onClick={friend.goBack}>Back to the other group</Button></div></Notice>}
          <div className="foot"><Button type="submit" className="firm wide" busy={busy} disabled={!name.trim()}>Join and see the menu</Button></div>
        </form>
      )}
    />
  );
}

/** Inside the group: the menu with the own rules, and what everybody picked. */
export function FriendMenu({ friend }: { friend: Friend }) {
  const { group, menu, menuProblem, reloadMenu, refusal, busyId } = friend;
  const [leaving, setLeaving] = useState(false);
  if (!group) return null;
  const me = group.people.find(({ number }) => number === group.you);
  const counts = Object.fromEntries((me?.lines ?? []).map(({ dish_id, quantity }) => [dish_id, quantity]));
  return (
    <Frame
      label="Who ordered what"
      stage={(
        <section className="view page">
          <h1 className="big">Your turn, {me?.name ?? me?.label}</h1>
          <p className="lead">The menu of {group.restaurant.name}, checked for you. Your friend orders for everyone, until {clockTime(group.expires_at)}.</p>
          {refusal && <p className="f-problem" role="alert">{refusalWords(refusal)}</p>}
          <div className="scroll columns">{menu ? <MenuRows dishes={menu.dishes} counts={counts} busyId={busyId} blocked="Your own rules for this group block it" onChange={(dish, quantity) => void friend.setQuantity(dish.dish_id, quantity)} /> : menuProblem ? <Notice title="This menu did not open" alert><p>{refusalWords(menuProblem)}</p><div className="actions"><Button className="firm" onClick={reloadMenu}>Try again</Button></div></Notice> : <Wait label="Opening the menu" slowText="Still opening the menu, one moment." />}</div>
        </section>
      )}
      sheet={(
        <div className="part">
          <People people={group.people.map((person) => (person.number === group.you ? { ...person, rules: group.your_rules } : person))} you={group.you} total={group.total} />
          <div className="foot">
            {leaving ? <div className="two"><Button onClick={() => setLeaving(false)}>Stay</Button><Button className="firm" onClick={() => void friend.leave()}>Yes, leave</Button></div>
              : <Button className="wide" onClick={() => setLeaving(true)}>Leave the group</Button>}
          </div>
        </div>
      )}
    />
  );
}

export const GroupOver = ({ why }: { why: string }) => (
  <Frame
    label="What now"
    stage={<section className="view page"><h1 className="big">That is it</h1><p className="lead" role="status">{why}</p><Genie className="after" /></section>}
    sheet={<div className="part"><h2>Hungry again?</h2><p className="soft">Order for yourself, with your own rules. One city is all I need to know.</p><div className="foot"><Link className="btn firm wide" href="/order">Order your own</Link></div></div>}
  />
);
