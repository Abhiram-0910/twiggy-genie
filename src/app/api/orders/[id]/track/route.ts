import { userRoute } from '@/server/http';
import { wayOfOrder } from '@/server/orders';

export const GET = userRoute((userId, _request, { id }) => wayOfOrder(userId, id));
