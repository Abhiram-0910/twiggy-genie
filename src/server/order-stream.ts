import type { Order } from '@/contract';
import { logFault } from './fault';
import { trackOrder } from './orders';

/** Vercel ends a function after 300 seconds. We end first, and the page connects again. */
const STREAM_MS = 280_000;
/** How soon a cancel from another tab is seen. The other changes are known in advance. */
const LOOK_MS = 5_000;
/** The driver can wait for ever on a connection that died without an error. Then the page heard nothing, not even an end. */
const ANSWER_MS = 5_000;
const tooLate = () => new Promise<never>((_, reject) => setTimeout(reject, ANSWER_MS, new Error('the database did not answer')));
const isOver = ({ status }: Order) => status === 'DELIVERED' || status === 'CANCELLED';

/** The order now and at each change of status, as server-sent events. Ends after the last status or after 280 seconds. */
export function orderStream(userId: string, first: Order, streamMs = STREAM_MS): Response {
  const text = new TextEncoder();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const end = Date.now() + streamMs;
      const send = (order: Order) => controller.enqueue(text.encode(`data: ${JSON.stringify(order)}\n\n`));
      const next = (last: Order) => {
        if (isOver(last) || Date.now() >= end) return controller.close();
        const wait = Math.min(LOOK_MS, (last.seconds_to_next ?? Infinity) * 1000, end - Date.now());
        timer = setTimeout(() => void look(last), wait);
      };
      const look = async (last: Order) => {
        try {
          const now = await Promise.race([trackOrder(userId, last.order_id), tooLate()]);
          if (!now.ok) return controller.close();
          if (now.status !== last.status) send(now);
          else controller.enqueue(text.encode(': still here\n\n'));
          next(now);
        } catch (error) {
          // The page connects again, so a short fault of the database costs two seconds and no status.
          const id = logFault('GET /api/orders/[id]/stream', error);
          clearTimeout(timer);
          try {
            controller.enqueue(text.encode(`: request ${id} failed\n\n`));
            controller.close();
          } catch { /* the page is gone already */ }
        }
      };
      send(first);
      next(first);
    },
    cancel: () => clearTimeout(timer),
  });
  return new Response(stream, { headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-transform' } });
}
