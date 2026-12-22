import { userRoute } from '@/server/http';
import { cancelOrder } from '@/server/orders';

export const POST = userRoute((userId, _request, { id }) => cancelOrder(userId, id));
