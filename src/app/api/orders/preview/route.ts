import { previewInputSchema } from '@/contract';
import { previewOrder } from '@/server/checkout';
import { checked, readJson, userRoute } from '@/server/http';

export const POST = userRoute(async (userId, request) => (
  checked(previewInputSchema, await readJson(request), (input) => previewOrder(userId, input))
));
