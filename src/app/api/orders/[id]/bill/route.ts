import { userRoute } from '@/server/http';
import { billOfOrder } from '@/server/orders';

export const GET = userRoute((userId, _request, { id }) => billOfOrder(userId, id));
