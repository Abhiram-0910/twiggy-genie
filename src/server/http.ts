import type { z } from 'zod';
import { type RefusalCode, refuse, type Result } from '@/contract';
import { auth } from './auth';
import { inTime, LOAD_MS, ourFault } from './fault';
import { findToken } from './tokens';

const STATUS: Partial<Record<RefusalCode, number>> = {
  INVALID_INPUT: 400, UNAUTHENTICATED: 401, NOT_FOUND: 404, RATE_LIMITED: 429, TEMPORARY_ERROR: 503,
};

export function reply(result: Result<object>): Response {
  return Response.json(result, { status: result.ok ? 200 : (STATUS[result.refusal.code] ?? 409) });
}

const bearerOf = (request: Request) => request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];

/** The session cookie of the web app, or a bearer token. */
export async function currentUser(request: Request): Promise<string | undefined> {
  const token = bearerOf(request);
  if (token) return (await findToken(token))?.userId;
  return (await auth.api.getSession({ headers: request.headers }))?.user.id;
}

type Params = { id: string };
/** `who` is the user id, or in a friend route the secret of the friend. A route that streams returns its own response. */
type Handler = (who: string, request: Request, params: Params) => Promise<Result<object> | Response>;

function decoded(text: string): string {
  try { return decodeURIComponent(text); } catch { return text; }
}
/** `GET /api/orders/[id]`: the pattern of the route, because an id in the path belongs to a user. */
function patternOf(request: Request, { id }: Partial<Params> = {}) {
  const path = new URL(request.url).pathname.split('/');
  return `${request.method} ${path.map((part) => (id !== undefined && decoded(part) === decoded(id) ? '[id]' : part)).join('/')}`;
}

/** Wraps an API route: first who is calling, then the service, and never a stack trace to the caller. */
function route(whoIs: (request: Request) => Promise<string | undefined>, nobody: string, handler: Handler) {
  return async (request: Request, context: { params: Promise<unknown> }): Promise<Response> => {
    const params = (await context.params) as Params;
    const answer = async () => {
      const who = await whoIs(request);
      if (!who) return reply(refuse('UNAUTHENTICATED', nobody));
      const result = await handler(who, request, params);
      return result instanceof Response ? result : reply(result);
    };
    try {
      return await (request.method === 'GET' ? inTime(answer(), LOAD_MS) : answer());
    } catch (error) {
      return reply(ourFault(patternOf(request, params), error));
    }
  };
}

export const userRoute = (handler: Handler) => route(currentUser, 'Please log in.', handler);
export const sessionRoute = (handler: Handler) => route(async (request) => (
  (await auth.api.getSession({ headers: request.headers }))?.user.id
), 'Please log in.', handler);
/** For friends without an account. The handler gets the secret unchecked: the group service finds what it belongs to. */
export const friendRoute = (handler: Handler) => route(async (request) => bearerOf(request), 'Open the link of the group order again.', handler);

/** The screen of the kitchen has no account either: its link opens one order. A scheme of its own, so that it is no login. */
export const kitchenRoute = (handler: Handler) => route(async (request) => request.headers.get('authorization')?.match(/^Kitchen (\S+)$/i)?.[1], 'Open the link of the kitchen again.', handler);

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
