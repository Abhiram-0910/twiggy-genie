import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Order } from '@/contract';

const track = vi.hoisted(() => vi.fn());
vi.mock('@/server/orders', () => ({ trackOrder: track }));
import { orderStream } from '@/server/order-stream';

const placed = { ok: true, order_id: 'ord_1', status: 'PLACED', seconds_to_next: 60 } as unknown as { ok: true } & Order;

/** Reads on until the stream closes and notes the longest silence. The page takes 12 seconds without a byte for a dead line. */
async function watch(response: Response) {
  const seen = { closed_after: null as number | null, longest: 0 };
  const start = Date.now();
  let last = start;
  const reader = response.body!.getReader();
  void (async () => {
    for (;;) {
      const { done } = await reader.read();
      seen.longest = Math.max(seen.longest, Date.now() - last);
      last = Date.now();
      if (done) { seen.closed_after = last - start; return; }
    }
  })();
  await vi.advanceTimersByTimeAsync(100_000);
  return { ...seen, longest: Math.max(seen.longest, seen.closed_after === null ? Date.now() - last : 0) };
}

beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'error').mockImplementation(() => undefined); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); track.mockReset(); });

it('closes when the database never answers, so that the page can connect again', async () => {
  track.mockResolvedValueOnce(placed).mockReturnValue(new Promise(() => undefined));
  const { closed_after, longest } = await watch(orderStream('user', placed));
  expect(closed_after).toBe(15_000); // two looks after 5 s each, the second waits 5 s in vain
  expect(longest).toBeLessThan(12_000);
});

it('stays open and never silent when the database is slow but answers', async () => {
  track.mockImplementation(() => new Promise((resolve) => setTimeout(resolve, 4_000, placed)));
  const { closed_after, longest } = await watch(orderStream('user', placed));
  expect(closed_after).toBeNull();
  expect(longest).toBeLessThan(12_000);
});
