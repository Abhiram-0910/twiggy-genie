import { randomBytes } from 'node:crypto';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { betterAuth } from 'better-auth';
import { createAuthMiddleware } from 'better-auth/api';
import { eq } from 'drizzle-orm';
import { db, isLocal } from '@/db/client';
import * as schema from '@/db/schema';
import { endAllAssistantAccess } from './auth-assistant-connections';
import { assistantPlugins } from './auth-assistant-provider';
import { ASSISTANT_LOGIN, assistantOrigin } from './auth-assistant-config';
import { ASSISTANT_CONSENT_ENDPOINT, prepareAssistantRequest, isAssistantAuthRoute } from './auth-assistant-http';
import { inTime, kindOf, LOAD_MS, ourFault } from './fault';
import { canSend, sendMail } from './mail';
import { LINK_MINUTES, resetMail } from './reset-mail';
import { languageOfUser, loadProfile } from './users';

/** Local runs and the build need no key: they get a random secret per process. A live server without one must not start. */
function readSecret(): string {
  if (process.env.BETTER_AUTH_SECRET) return process.env.BETTER_AUTH_SECRET;
  const isBuild = process.env.NEXT_PHASE === 'phase-production-build';
  if (!isLocal && !isBuild) throw new Error('BETTER_AUTH_SECRET is not set');
  const cache = globalThis as { twiggySecret?: string };
  return (cache.twiggySecret ??= randomBytes(32).toString('hex'));
}

export const authSecret = readSecret();

async function endKeysFor(userId: string) {
  await db.delete(schema.apiToken).where(eq(schema.apiToken.user_id, userId));
  await endAllAssistantAccess(userId);
}

export const auth = betterAuth({
  secret: authSecret,
  baseURL: process.env.BETTER_AUTH_URL,
  // Next.js reports 127.0.0.1 as localhost, so a local run would refuse the sign-up at the address the browser shows. Never on the live server.
  ...(isLocal && { trustedOrigins: ['http://localhost:*', 'http://127.0.0.1:*'] }),
  database: drizzleAdapter(db, { provider: 'pg', schema }),
  plugins: assistantPlugins,
  emailAndPassword: {
    enabled: true, minPasswordLength: 8, resetPasswordTokenExpiresIn: LINK_MINUTES * 60,
    // Called by src/server/reset.ts only. The link of the library is not used: it would need a third open route.
    sendResetPassword: async ({ user, token }) => sendMail(resetMail(user.email, token, await languageOfUser(user.id))),
    // Whoever knew the old password may hold a session, a key or another link. All of them end.
    revokeSessionsOnPasswordReset: true,
    onPasswordReset: async ({ user }) => {
      await endKeysFor(user.id);
      await db.delete(schema.verification).where(eq(schema.verification.value, user.id));
    },
  },
  /**
   * A good link ends the keys for assistants before the password is saved, and after the limit on tries. When that fails, the password stays as it
   * was and the link still works. The other way round somebody else could keep a key that the user believes to be gone.
   */
  hooks: {
    before: createAuthMiddleware(async ({ path, body, context }) => {
      if (path !== '/reset-password') return;
      const { token, newPassword } = (body ?? {}) as { token?: unknown; newPassword?: unknown };
      const { minPasswordLength, maxPasswordLength } = context.password.config;
      if (typeof token !== 'string' || typeof newPassword !== 'string' || newPassword.length < minPasswordLength || newPassword.length > maxPasswordLength) return;
      const found = await context.internalAdapter.findVerificationValue(`reset-password:${token}`);
      if (found && found.expiresAt > new Date()) await endKeysFor(found.value);
    }),
  },
  // The table keeps only a hash of the token in a link.
  verification: { storeIdentifier: 'hashed' },
  logger: { level: 'error', log: (_level, _text, ...rest) => console.error('Login service:', kindOf(rest.find((part) => part instanceof Error))) },
  // Otherwise the library prints the whole error, and with it the values of the query. serveAuth logs it instead.
  onAPIError: { throw: true, errorURL: `${assistantOrigin}${ASSISTANT_LOGIN}` },
  // In the database, because serverless instances do not share memory. Active in production builds.
  // "Who is logged in?" is asked on every page and has nothing to guess, so many people behind one address do not lock each other out.
  rateLimit: { storage: 'database', customRules: { '/get-session': false } },
});

/**
 * The only routes that the pages use. The library has many more: change of password or mail address, deleting the account, list and
 * end the sessions of others. With a test login from the README one visitor could lock out the next, so they do not exist here.
 * Asking for a link to a new password has a route of its own beside this one.
 */
const OPEN = ['/sign-up/email', '/sign-in/email', '/sign-out', '/get-session'].map((path) => `/api/auth${path}`);

/** The routes of the login library, with our log and an answer that carries the request id when we are at fault. */
export async function serveAuth(request: Request): Promise<Response> {
  const { pathname } = new URL(request.url);
  const oauth = isAssistantAuthRoute(request.method, pathname);
  const isOpen = oauth || OPEN.includes(pathname) || (canSend() && request.method === 'POST' && pathname === '/api/auth/reset-password');
  if (!isOpen) return Response.json({ code: 'NOT_FOUND', message: 'Not found' }, { status: 404 });
  const where = `${request.method} ${pathname}`;
  let fault: ReturnType<typeof ourFault>;
  try {
    const prepared = oauth ? await prepareAssistantRequest(request, pathname) : request;
    if (prepared instanceof Response) return prepared;
    if (pathname === ASSISTANT_CONSENT_ENDPOINT && oauth) {
      const choice = await prepared.clone().json().catch(() => null) as { accept?: unknown } | null;
      if (choice?.accept === true) {
        const session = await auth.api.getSession({ headers: request.headers });
        if (session && !await loadProfile(session.user.id)) {
          return Response.json({ error: 'invalid_request', error_description: 'Save your food rules before allowing access.' }, { status: 400 });
        }
      }
    }
    const answer = await (request.method === 'GET' ? inTime(auth.handler(prepared), LOAD_MS) : auth.handler(prepared));
    if (answer.status < 500) return answer;
    fault = ourFault(`${where}, status ${answer.status},`, undefined);
  } catch (error) {
    fault = ourFault(where, error);
  }
  // The page of the login reads `message`, as in every other answer of the library.
  return Response.json({ code: fault.refusal.code, message: fault.refusal.message }, { status: 503 });
}
