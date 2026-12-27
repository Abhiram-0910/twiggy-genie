import { userRoute } from '@/server/http';
import { openKitchen } from '@/server/kitchen';

export const POST = userRoute((userId, _request, { id }) => openKitchen(userId, id));
