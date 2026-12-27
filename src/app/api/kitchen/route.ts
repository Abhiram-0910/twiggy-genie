import { kitchenAnswerSchema } from '@/contract';
import { checked, kitchenRoute, readJson } from '@/server/http';
import { answerAsKitchen, showKitchen } from '@/server/kitchen';

export const GET = kitchenRoute(showKitchen);
export const POST = kitchenRoute(async (token, request) => (
  checked(kitchenAnswerSchema, await readJson(request), (input) => answerAsKitchen(token, input))
));
