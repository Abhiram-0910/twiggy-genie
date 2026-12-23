import { getMenu } from '@/server/catalog';
import { userRoute } from '@/server/http';

export const GET = userRoute((userId, request, { id }) =>
  getMenu(userId, id, new URL(request.url).searchParams.get('chat_id') ?? undefined));
