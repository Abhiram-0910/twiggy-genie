import { currentUser, userRoute } from '@/server/http';
import { orderStream } from '@/server/order-stream';
import { trackOrder } from '@/server/orders';

export const maxDuration = 300;

export const GET = userRoute(async (userId, request, { id }) => {
  const order = await trackOrder(userId, id);
  return order.ok ? orderStream(userId, order, undefined, async () => await currentUser(request) === userId) : order;
});
