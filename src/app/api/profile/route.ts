import { profileInputSchema } from '@/contract';
import { checked, readJson, userRoute } from '@/server/http';
import { saveProfile, showProfile } from '@/server/users';

export const GET = userRoute(showProfile);

export const PUT = userRoute(async (userId, request) => (
  checked(profileInputSchema, await readJson(request), async (input) => ({ ok: true, profile: await saveProfile(userId, input) }))
));
