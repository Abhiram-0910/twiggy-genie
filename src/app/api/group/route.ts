import { endGroup, openGroup, showGroup } from '@/server/group';
import { userRoute } from '@/server/http';

export const GET = userRoute(showGroup);
export const POST = userRoute(openGroup);
export const DELETE = userRoute(endGroup);
