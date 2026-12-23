import type { ReactNode } from 'react';

type BillTableProps = { total: number; children: ReactNode };

export function BillTable({ total, children }: BillTableProps) {
  return (
    <table>
      <thead>
        <tr><th scope="col">Particulars</th><th scope="col">Qty</th><th scope="col">Rate</th><th scope="col">Amount</th></tr>
      </thead>
      <tbody>{children}</tbody>
      <tfoot>
        <tr><td colSpan={3}>Total, dishes only</td><td>₹{total}</td></tr>
      </tfoot>
    </table>
  );
}

type BillLineProps = {
  line: { dish_id: string; name: string; quantity: number; unit_price: number };
  /** Without it the line cannot be changed: a friend's dish, or an order that is placed. */
  onQty?: (dishId: string, quantity: number) => void;
  busy?: boolean;
};

export function BillLine({ line, onQty, busy = false }: BillLineProps) {
  const { dish_id, name, quantity, unit_price } = line;
  return (
    <tr>
      <td>
        {name}
        {onQty && (
          <div className="line-tools">
            <button type="button" className="btn-mini" disabled={busy} aria-label={`Decrease ${name} quantity`} onClick={() => onQty(dish_id, quantity - 1)}>-</button>
            <button type="button" className="btn-mini" disabled={busy || quantity >= 20} aria-label={`Increase ${name} quantity`} onClick={() => onQty(dish_id, quantity + 1)}>+</button>
            <button type="button" className="link-btn text-sm" disabled={busy} aria-label={`Remove ${name}`} onClick={() => onQty(dish_id, 0)}>Remove</button>
          </div>
        )}
      </td>
      <td>{quantity}</td>
      <td>{unit_price}</td>
      <td>{unit_price * quantity}</td>
    </tr>
  );
}
