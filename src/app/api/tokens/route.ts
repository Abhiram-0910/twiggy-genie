import { userRoute } from '@/server/http';
import { createToken, listTokens, revokeTokens } from '@/server/tokens';

/** Id, made on and valid until. Never the key, which the server does not have, and never its hash. */
export const GET = userRoute(listTokens);

export const POST = userRoute(async (userId) => ({ ok: true, ...(await createToken(userId)) }));

export const DELETE = userRoute(async (userId) => ({ ok: true, revoked: await revokeTokens(userId) }));
