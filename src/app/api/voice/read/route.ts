import { checked, readJson, userRoute } from '@/server/http';
import { markRead, readSchema } from '@/voice/read';

/** "The bill was read aloud to its end." Without this report a bare spoken "yes" orders nothing. */
export const POST = userRoute(async (userId, request) => checked(readSchema, await readJson(request), (input) => markRead(userId, input)));
