import { userRoute } from '@/server/http';
import { createToken, revokeTokens } from '@/server/tokens';

export const POST = userRoute(async (userId) => ({ ok: true, ...(await createToken(userId)) }));

export const DELETE = userRoute(async (userId) => ({ ok: true, revoked: await revokeTokens(userId) }));
