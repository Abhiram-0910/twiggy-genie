import { userRoute } from '@/server/http';
import { suggest } from '@/server/suggestions';

export const GET = userRoute((userId) => suggest(userId));
