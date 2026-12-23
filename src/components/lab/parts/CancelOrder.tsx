import type { Order } from '@/contract';
import type { ChatOrders } from '@/components/lib/use-chat-orders';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

export function CancelOrder({ order, orders }: { order: Order; orders: ChatOrders }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="lg" loading={orders.cancellingId === order.order_id}>Cancel</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Cancel this order?</DialogTitle>
        <DialogDescription>{order.restaurant.name}, ₹{order.total}. This works only until the kitchen starts.</DialogDescription>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline" size="lg">Keep it</Button></DialogClose>
          <DialogClose asChild><Button variant="destructive" size="lg" onClick={() => void orders.cancel(order.order_id)}>Cancel the order</Button></DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
