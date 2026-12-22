import { removeFriend } from '@/server/group';
import { userRoute } from '@/server/http';

/** The id is the number of the friend: 1 for "Friend 1". */
export const DELETE = userRoute((userId, _request, { id }) => removeFriend(userId, Number(id)));
