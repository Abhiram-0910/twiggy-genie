import { MAX_QUANTITY } from '@/contract';
import { useWords } from '@/components/lib/use-language';
import { Icon } from './Icon';
import { Roll } from './Roll';

type QtyProps = { dish: string; quantity: number; disabled?: boolean; onChange: (quantity: number) => void };

/** One less at 1 takes the dish away. The most of one dish is the number of the server. */
export function QtyStepper({ dish, quantity, disabled = false, onChange }: QtyProps) {
  const t = useWords();
  return (
    <div className="qty" role="group" aria-label={t('How many {dish}', { dish })}>
      <button type="button" disabled={disabled} aria-label={t(quantity === 1 ? 'Remove {dish}' : 'One less {dish}', { dish })} onClick={() => onChange(quantity - 1)}><Icon name="minus" /></button>
      <Roll>{String(quantity)}</Roll>
      <button type="button" disabled={disabled || quantity >= MAX_QUANTITY} aria-label={t('One more {dish}', { dish })} onClick={() => onChange(quantity + 1)}><Icon name="plus" /></button>
    </div>
  );
}
