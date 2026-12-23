import { friendItemInputSchema } from '@/contract';
import { setFriendItem } from '@/server/group';
import { checked, friendRoute, readJson } from '@/server/http';

export const PUT = friendRoute(async (key, request) => (
  checked(friendItemInputSchema, await readJson(request), (input) => setFriendItem(key, input))
));
