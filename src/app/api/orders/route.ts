import { placeInputSchema } from '@/contract';
import { placeOrder } from '@/server/checkout';
import { checked, readJson, userRoute } from '@/server/http';
import { listOrders } from '@/server/orders';

export const GET = userRoute(listOrders);

export const POST = userRoute(async (userId, request) => (
  checked(placeInputSchema, await readJson(request), (input) => placeOrder(userId, input.confirmation_id))
));
