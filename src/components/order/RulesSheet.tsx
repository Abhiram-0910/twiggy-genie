import Link from 'next/link';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { ruleRows } from '@/components/lib/rule-rows';
import { rupees } from '@/components/lib/words';
import { Button } from '@/components/parts/Button';
import { Icon, Tick } from '@/components/parts/Icon';
import { Roll } from '@/components/parts/Roll';

/** The sheet at rest: the five rules that hold for the next order. They follow the sentence while it is written. */
export function RulesSheet() {
  const { identity, account, asked, fromGenie, draft, chips, limits, cart, hand, turns } = useTheDesk();
  const { profile, suggestions } = account;
  const rows = ruleRows({ profile, asked, fromGenie, typed: draft.text, askAgainAbove: limits.askAgainAbove });
  const usual = suggestions?.usual[0];
  const hasFoot = Boolean((chips.facts && !turns.length) || (usual && !turns.length) || (identity.kind !== 'user' && identity.kind !== 'loading'));
  return (
    <div className="part">
      <h2>Your rules</h2>
      <p className="soft extra">Your sentence can add rules. It can never loosen them.</p>
      <ul className={`rule-list ${rows.some(({ on }) => on) ? '' : 'none'}`}>
        {rows.map(({ id, icon, name, value, on }) => (
          <li key={id} className={on ? 'on' : ''} data-new={Boolean(draft.text)}><Icon name={icon} /><span><small className="soft">{name}</small><b key={value}>{value}</b></span><Tick on={on} /></li>
        ))}
      </ul>
      {hasFoot && (
        <div className="foot">
          {chips.facts && !turns.length && <p className="fits extra"><Roll big>{String(chips.facts.fitting)}</Roll><span className="soft">of {chips.facts.dishes} dishes fit right now</span></p>}
          {usual && !turns.length ? (
            <Button className="wide" busy={cart.busy !== null} disabled={!cart.cart} onClick={() => void hand.usual(usual)}>{usual.times > 1 ? 'My usual' : 'Same as last time'}: {usual.dish.name}, {rupees(usual.dish.price)}</Button>
          ) : identity.kind !== 'user' && identity.kind !== 'loading' && (
            <div className="two">
              <Link className="btn wide" href="/login">Log in</Link>
              <Link className="btn wide" href="/signup">Sign up</Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
