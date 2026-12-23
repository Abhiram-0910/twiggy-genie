import { joinInputSchema } from '@/contract';
import { joinGroup, lookAtLink } from '@/server/group';
import { checked, friendRoute, readJson } from '@/server/http';

export const GET = friendRoute(lookAtLink);

export const POST = friendRoute(async (link, request) => (
  checked(joinInputSchema, await readJson(request), (input) => joinGroup(link, input))
));
