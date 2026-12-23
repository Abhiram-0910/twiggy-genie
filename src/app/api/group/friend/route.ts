import { leaveGroup, showFriend } from '@/server/group';
import { friendRoute } from '@/server/http';

export const GET = friendRoute(showFriend);
export const DELETE = friendRoute(leaveGroup);
