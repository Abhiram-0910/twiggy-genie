import type { z } from 'zod';
import { type RefusalCode, refuse, type Result } from '@/contract';
import { auth } from './auth';
import { findToken } from './tokens';

const STATUS: Partial<Record<RefusalCode, number>> = {
  INVALID_INPUT: 400, UNAUTHENTICATED: 401, NOT_FOUND: 404, RATE_LIMITED: 429, TEMPORARY_ERROR: 503,
};

export function reply(result: Result<object>): Response {
  return Response.json(result, { status: result.ok ? 200 : (STATUS[result.refusal.code] ?? 409) });
}

/** The session cookie of the web app, or a bearer token. */
async function currentUser(request: Request): Promise<string | undefined> {
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (token) return (await findToken(token))?.userId;
  return (await auth.api.getSession({ headers: request.headers }))?.user.id;
}

type Params = { id: string };
/** A route that streams returns its own response; every other one returns a result. */
type Handler = (userId: string, request: Request, params: Params) => Promise<Result<object> | Response>;

/** Wraps an API route: login first, then the service, and never a stack trace to the caller. */
export function userRoute(handler: Handler) {
  return async (request: Request, context: { params: Promise<unknown> }): Promise<Response> => {
    try {
      const userId = await currentUser(request);
      if (!userId) return reply(refuse('UNAUTHENTICATED', 'Please log in.'));
      const answer = await handler(userId, request, (await context.params) as Params);
      return answer instanceof Response ? answer : reply(answer);
    } catch (error) {
      console.error(`${request.method} ${new URL(request.url).pathname} failed:`, error);
      return reply(refuse('TEMPORARY_ERROR', 'Something went wrong on our side. Please try again.'));
    }
  };
}

/** Checks a value against a schema and passes it on, or refuses with the reasons. */
export async function checked<T extends z.ZodType, R extends Result<object> | Response>(
  schema: T, value: unknown, next: (input: z.output<T>) => Promise<R>,
): Promise<R | ReturnType<typeof refuse>> {
  const parsed = schema.safeParse(value);
  if (parsed.success) return next(parsed.data);
  const reasons = parsed.error.issues.map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`);
  return refuse('INVALID_INPUT', reasons.join('; '));
}

/** The body as JSON; anything else becomes undefined and fails the schema. */
export const readJson = (request: Request): Promise<unknown> => request.json().catch(() => undefined);
