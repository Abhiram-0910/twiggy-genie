import { userRoute } from '@/server/http';
import { disagreeWithOrderCase } from '@/server/order-cases';

export const POST = userRoute((userId, _request, { id }) => disagreeWithOrderCase(userId, id));
