import { checked, reply } from '@/server/http';
import { choicesInputSchema, readChoices } from './choices';

/** No login: a friend with a group link and a person who signs up need the lists too. */
export async function GET(request: Request): Promise<Response> {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  return reply(await checked(choicesInputSchema, query, async (input) => ({ ok: true as const, ...readChoices(input) })));
}
