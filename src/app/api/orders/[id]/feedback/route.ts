import { userRoute } from '@/server/http';
import { recordDeliveredAsAsked } from '@/server/order-cases';

export const POST = userRoute((userId, _request, { id }) => recordDeliveredAsAsked(userId, id));
