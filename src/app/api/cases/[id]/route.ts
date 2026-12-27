import { userRoute } from '@/server/http';
import { readOrderCase } from '@/server/order-cases';

export const GET = userRoute((userId, _request, { id }) => readOrderCase(userId, id));
