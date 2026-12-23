'use client';

import { cn } from 'cn';
import { Check, CircleX } from 'lucide-react';
import { STOPS } from '@/components/OrderRoad';
import { Button } from '@/components/ui/button';
import type { LabView } from '../use-lab-view';
import { CancelOrder } from './CancelOrder';
import { SecondYes } from './SecondYes';

/** The one main action: check the bill, say yes, being placed, placed. It stays in one place while it changes. */
export function YesAction({ view, className }: { view: LabView; className?: string }) {
  const { stage, bill, order, total, placing, busy, desk, genie } = view;
  const wide = cn('w-full', className);
  if (order) {
    const cancelled = order.status === 'CANCELLED';
    return (
      <div className="flex gap-2">
        <p
          role="status" key={cancelled ? 'off' : 'on'}
          className={cn(
            'flex h-14 flex-1 animate-confirm items-center justify-center gap-2 rounded-md text-lg font-semibold',
            cancelled ? 'bg-destructive-soft text-destructive' : 'bg-ok-soft text-ok', className,
          )}
        >
          {cancelled ? <CircleX aria-hidden="true" /> : <Check aria-hidden="true" strokeWidth={3} />}
          {cancelled ? 'Cancelled' : order.status === 'PLACED' ? 'Order placed' : STOPS.find(({ status }) => status === order.status)?.label}
        </p>
        {order.can_cancel && <CancelOrder order={order} orders={genie.orders} />}
      </div>
    );
  }
  if (stage === 'cart') {
    return (
      <Button size="lg" className={wide} loading={desk.previewing || busy} onClick={() => void desk.runPreview()}>
        {desk.previewing || busy ? 'Checking the bill' : 'Check the bill'}
      </Button>
    );
  }
  if (!bill) return null;
  return (
    <>
      <Button size="lg" className={wide} data-yes-button="true" loading={placing} disabled={busy} onClick={() => genie.sayYes(bill)}>
        {placing ? 'Placing your order' : `Yes, order for ₹${total.toLocaleString('en-IN')}`}
      </Button>
      <SecondYes view={view} />
    </>
  );
}
