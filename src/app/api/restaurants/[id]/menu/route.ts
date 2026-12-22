import { getMenu } from '@/server/catalog';
import { userRoute } from '@/server/http';

export const GET = userRoute((userId, _request, { id }) => getMenu(userId, id));
