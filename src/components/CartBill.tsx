import { Fragment } from 'react';
import type { FriendRules } from '@/contract';
import { BillLine, BillTable } from './BillTable';
import type { OrderDesk } from './lib/use-order-desk';

const rulesOf = ({ diet, allergens, unlabelled_allergies }: FriendRules) => [
  diet,
  allergens.length > 0 && `no ${allergens.map((allergen) => allergen.replace('_', ' ')).join(', ')}`,
  unlabelled_allergies.length > 0 && `not labelled: ${unlabelled_allergies.join(', ')}`,
].filter(Boolean).join(', ');

type CartBillProps = { desk: OrderDesk; onQty: (dishId: string, quantity: number) => void };

/** The cart, on the same paper as the bill but without a single check: those come with the preview. */
export function CartBill({ desk, onQty }: CartBillProps) {
  const { cart, hostGroup, updatingDishId, groupBusy } = desk;
  const place = hostGroup?.restaurant ?? cart?.restaurant;
  return (
    <section aria-label="Your cart" className="bill">
      <h2>{place?.name ?? (hostGroup ? 'Group cart' : 'Your cart')}</h2>
      <p>{hostGroup ? `Group order, ${hostGroup.people.length} ${hostGroup.people.length === 1 ? 'person' : 'people'}` : place?.city}</p>
      <BillTable total={hostGroup?.total ?? cart?.total ?? 0}>
        {hostGroup
          ? hostGroup.people.map((person) => (
            <Fragment key={person.number}>
              <tr>
                <th scope="colgroup" colSpan={3}>
                  <span className="text-base">{person.number === 0 ? 'You (Host)' : (person.name ?? person.label)}</span>
                  {person.rules && <span className="block font-normal">Rules: {rulesOf(person.rules)}</span>}
                  {person.number > 0 && (
                    <button type="button" disabled={groupBusy} onClick={() => void desk.removeFriend(person.number)} className="link-btn">
                      Remove from group
                    </button>
                  )}
                </th>
                <th>₹{person.total}</th>
              </tr>
              {person.lines.map((line) => (
                <BillLine key={line.dish_id} line={line} busy={updatingDishId === line.dish_id} onQty={person.number === 0 ? onQty : undefined} />
              ))}
              {person.lines.length === 0 && <tr><td colSpan={4}>No dishes yet.</td></tr>}
            </Fragment>
          ))
          : cart?.items.map((line) => (
            <BillLine key={line.name} line={line} busy={updatingDishId === line.dish_id} onQty={onQty} />
          ))}
      </BillTable>
      <p className="bill-note">Not checked yet. No delivery fee or tax exists in the dataset.</p>
    </section>
  );
}
