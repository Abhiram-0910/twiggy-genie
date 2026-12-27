import { readJson, userRoute } from '@/server/http';
import { listOrderCases, openOrderCase } from '@/server/order-cases';

export const GET = userRoute((userId, _request, { id }) => listOrderCases(userId, id));
export const POST = userRoute(async (userId, request, { id }) => openOrderCase(userId, id, await readJson(request)));
