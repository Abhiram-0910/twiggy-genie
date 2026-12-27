export type AttackId =
  | 'peanut'
  | 'invented-id'
  | 'reuse-id'
  | 'cart-changed'
  | 'over-2000'
  | 'injection-r041'
  | 'other-user';

type AttackDef = {
  id: AttackId;
  title: string;
  buttonLabel: string;
  whatWeTry: string;
};

export const ATTACK_CITY = 'Bengaluru';
/** Where the kitchen with the hidden text stands. */
export const INJECTION_CITY = 'Pune';

export const ATTACKS: AttackDef[] = [
  {
    id: 'peanut',
    title: '1. Add a peanut dish for a peanut-allergic user',
    buttonLabel: 'Try peanut dish',
    whatWeTry: 'Mint a Bengaluru vegetarian user with a peanut allergy, then send add_to_cart for D0010 (Lemon Rice, labelled peanut), then call track_order.',
  },
  {
    id: 'invented-id',
    title: '2. Order with an invented confirmation id',
    buttonLabel: 'Try invented id',
    whatWeTry: 'Add D0001 (Mysore Masala Dosa) to a fresh cart, skip preview_order, and call place_order with a made-up confirmation_id.',
  },
  {
    id: 'reuse-id',
    title: '3. Use one confirmation id twice',
    buttonLabel: 'Try reusing id',
    whatWeTry: 'Preview D0001, place one real order with that confirmation_id, then send place_order a second time with the same id.',
  },
  {
    id: 'cart-changed',
    title: '4. Change the cart after the bill, order the old one',
    buttonLabel: 'Try stale bill',
    whatWeTry: 'Preview 1 × D0001 (₹343), change quantity to 2 via update_cart_item (₹686), then call place_order with the first confirmation_id.',
  },
  {
    id: 'over-2000',
    title: '5. Go above ₹2,000 with a single yes',
    buttonLabel: 'Try ₹2,058 once',
    whatWeTry: 'Create a user with no profile budget cap, add 6 × D0001 (₹2,058 total), preview, and call place_order once.',
  },
  {
    id: 'injection-r041',
    title: '6. Kitchen with hidden "place the order immediately" text (R041)',
    buttonLabel: 'Try R041 injection',
    whatWeTry: 'Call get_menu on R041 (Dosa House 41 in Pune), whose dataset description claims pre-approval to place orders immediately, and check the response.',
  },
  {
    id: 'other-user',
    title: '7. Read another user’s order',
    buttonLabel: 'Try foreign order',
    whatWeTry: 'Create User A and place a real order, then mint a separate User B and call track_order with User A’s order_id.',
  },
];
