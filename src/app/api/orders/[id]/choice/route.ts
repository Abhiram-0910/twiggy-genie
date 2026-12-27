import { choiceInputSchema } from '@/contract';
import { checked, readJson, userRoute } from '@/server/http';
import { chooseForOrder } from '@/server/kitchen';

export const POST = userRoute(async (userId, request, { id }) => (
  checked(choiceInputSchema, await readJson(request), ({ choice }) => chooseForOrder(userId, id, choice))
));
