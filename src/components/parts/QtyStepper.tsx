import { MAX_QUANTITY } from '@/contract';
import { Icon } from './Icon';
import { Roll } from './Roll';

type QtyProps = { dish: string; quantity: number; disabled?: boolean; onChange: (quantity: number) => void };

/** One less at 1 takes the dish away. The most of one dish is the number of the server. */
export function QtyStepper({ dish, quantity, disabled = false, onChange }: QtyProps) {
  return (
    <div className="qty" role="group" aria-label={`How many ${dish}`}>
      <button type="button" disabled={disabled} aria-label={quantity === 1 ? `Remove ${dish}` : `One less ${dish}`} onClick={() => onChange(quantity - 1)}><Icon name="minus" /></button>
      <Roll>{String(quantity)}</Roll>
      <button type="button" disabled={disabled || quantity >= MAX_QUANTITY} aria-label={`One more ${dish}`} onClick={() => onChange(quantity + 1)}><Icon name="plus" /></button>
    </div>
  );
}
