import { z } from 'zod';
import { ANSWER_LANGUAGES } from '@/contract/policy';
import { checked, readJson, userRoute } from '@/server/http';
import { languageOfUser, saveLanguage } from '@/server/users';

const schema = z.strictObject({ language: z.enum(ANSWER_LANGUAGES) });

/** The language in which Genie answers this user. It is no rule about food or money, so it touches neither cart nor bill. */
export const GET = userRoute(async (userId) => ({ ok: true as const, language: await languageOfUser(userId) }));
export const PUT = userRoute(async (userId, request) => checked(schema, await readJson(request), async ({ language }) => {
  await saveLanguage(userId, language);
  return { ok: true as const, language };
}));
