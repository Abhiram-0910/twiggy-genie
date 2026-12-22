import { profileInputSchema } from '@/contract';
import { checked, readJson, userRoute } from '@/server/http';
import { loadProfile, PROFILE_MISSING, saveProfile } from '@/server/users';

export const GET = userRoute(async (userId) => {
  const profile = await loadProfile(userId);
  return profile ? { ok: true, profile } : PROFILE_MISSING;
});

export const PUT = userRoute(async (userId, request) => (
  checked(profileInputSchema, await readJson(request), async (input) => ({ ok: true, profile: await saveProfile(userId, input) }))
));
