import { z } from 'zod';
import { refuse } from '@/contract';
import { checked, readJson, userRoute } from '@/server/http';
import { clean } from '@/voice/clean';
import { noFreeGoogle } from '@/voice/country';
import { MAX_HEARD_CHARS } from '@/voice/input';
import { voiceAllowed } from '@/voice/limit';

const schema = z.strictObject({ heard: z.string().trim().min(1).max(MAX_HEARD_CHARS) });

/** Without the live voice: what the microphone of the browser heard, as one clean sentence. On any refusal the page keeps the words. */
export const POST = userRoute(async (userId, request) => checked(schema, await readJson(request), async ({ heard }) => {
  if (noFreeGoogle(request)) return refuse('OUT_OF_AREA', 'This is not offered in your country.');
  if (!await voiceAllowed('clean', userId, request, { user: 60, address: 200 })) return refuse('RATE_LIMITED', 'Too many spoken messages in this hour.');
  return { ok: true as const, understood: await clean(heard) };
}));
