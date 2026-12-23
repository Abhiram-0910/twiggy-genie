import { cn } from 'cn';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { LabView, PanelLine } from '../use-lab-view';

const MAX = 20;

export function QtyStepper({ line, view, className }: { line: PanelLine; view: LabView; className?: string }) {
  const { dish_id, name, quantity } = line;
  const busy = view.desk.updatingDishId === dish_id || view.busy || view.placing;
  return (
    <div className={cn('flex w-fit items-center rounded-md border border-input', className)}>
      <Button
        variant="ghost" size="icon" aria-disabled={busy} onClick={() => !busy && view.changeQty(dish_id, quantity - 1)}
        aria-label={quantity === 1 ? `Remove ${name}` : `One less ${name}`}
      >
        {quantity === 1 ? <Trash2 /> : <Minus />}
      </Button>
      <span className="min-w-8 text-center text-lg font-semibold tabular-nums" aria-live="polite" aria-label={`Quantity ${quantity}`}>{quantity}</span>
      <Button
        variant="ghost" size="icon" disabled={quantity >= MAX} aria-disabled={busy} aria-label={`One more ${name}`}
        onClick={() => !busy && view.changeQty(dish_id, quantity + 1)}
      >
        <Plus />
      </Button>
    </div>
  );
}
