import { userRoute } from '@/server/http';
import { trackOrder } from '@/server/orders';

export const GET = userRoute((userId, _request, { id }) => trackOrder(userId, id));
