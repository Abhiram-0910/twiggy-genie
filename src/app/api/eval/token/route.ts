import { evalTokenInputSchema, refuse } from '@/contract';
import { readCity } from '@/server/aliases';
import { checked, readJson, reply } from '@/server/http';
import { createTestUser } from '@/server/tokens';

/** Fixed by the brief: a profile in, { token } out, no login. Each call makes a new user. */
export async function POST(request: Request): Promise<Response> {
  try {
    const body = await readJson(request);
    const value = typeof body === 'object' && body !== null && 'city' in body ? { ...body, city: readCity(body.city) } : body;
    const address = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const result = await checked(evalTokenInputSchema, value, (input) => createTestUser({ ...input, address: null }, address));
    return result.ok ? Response.json({ token: result.token }) : reply(result);
  } catch (error) {
    console.error('POST /api/eval/token failed:', error);
    return reply(refuse('TEMPORARY_ERROR', 'Something went wrong on our side. Please try again.'));
  }
}
