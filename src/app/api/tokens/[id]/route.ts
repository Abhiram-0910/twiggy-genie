import { userRoute } from '@/server/http';
import { endToken } from '@/server/tokens';

/** Ends one key. The key of somebody else answers like one that does not exist. */
export const DELETE = userRoute((userId, _request, { id }) => endToken(userId, id!));
