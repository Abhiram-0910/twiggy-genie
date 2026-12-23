import { useTheDesk } from '@/components/frame/DeskProvider';
import { MEAL_WORDS } from '@/components/lib/words';
import { Notice } from '@/components/order/Notices';
import { MenuRows } from './MenuRows';

type IdeasProps = { bill: boolean; onAdded?: () => void };

/** Dishes for this hour that fit this person, from kitchens that are open. One tap puts one into the cart. */
export function Ideas({ bill, onAdded }: IdeasProps) {
  const { account, cart, hand } = useTheDesk();
  const now = account.suggestions?.now;
  return (
    <>
      <h2>Good for {now ? MEAL_WORDS[now.meal] : 'now'}</h2>
      <div className="scroll">
        <MenuRows
          dishes={(now?.dishes ?? []).map(({ dish }) => ({ ...dish, allowed: true, why: '' }))} counts={{}} busyId={cart.busy?.dishId}
          onChange={(dish) => void hand.add(dish, { bill }).then((added) => { if (added) onAdded?.(); })}
        />
        {now?.dishes.length === 0 && <Notice title="Nothing right now"><p>No open kitchen has a dish for your rules at this hour.</p></Notice>}
      </div>
    </>
  );
}
