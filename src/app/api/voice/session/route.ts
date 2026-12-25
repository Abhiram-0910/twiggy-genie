import { refuse } from '@/contract';
import { userRoute } from '@/server/http';
import { loadProfile, PROFILE_MISSING } from '@/server/users';
import { noFreeGoogle } from '@/voice/country';
import { voiceAllowed } from '@/voice/limit';
import { LIVE_MODEL, liveToken } from '@/voice/live';

/** Whether the page may offer the live voice to this visitor at all. */
export const GET = userRoute(async (_userId, request) => ({ ok: true as const, live: !noFreeGoogle(request) && Boolean(process.env.GEMINI_API_KEY) }));

/** A short key with which the browser talks to the voice model directly. Without one the page uses the microphone of the browser. */
export const POST = userRoute(async (userId, request) => {
  if (noFreeGoogle(request)) return refuse('OUT_OF_AREA', 'The live voice is not offered in your country.');
  const profile = await loadProfile(userId);
  if (!profile) return PROFILE_MISSING;
  if (!await voiceAllowed('live', userId, request, { user: 12, address: 40 })) return refuse('RATE_LIMITED', 'Too many voice sessions in this hour.');
  return { ok: true as const, token: await liveToken(profile.city), model: LIVE_MODEL };
});
