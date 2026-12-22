import { friendMenu } from '@/server/group';
import { friendRoute } from '@/server/http';

export const GET = friendRoute(friendMenu);
