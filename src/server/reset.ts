import { createHmac, randomUUID } from 'node:crypto';
import { waitUntil } from '@vercel/functions';
import { and, count, eq, gt, lt } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db/client';
import { sentMail, user } from '@/db/schema';
import { auth, authSecret } from './auth';
import { logFault } from './fault';
import { readJson } from './http';
import { canSend } from './mail';

const HOUR_MS = 60 * 60_000;
export const RESET_LIMITS = { address: 3, visitor: 5, site: 100 };
/** Nobody owns such an address: the shared test logins of the README end in .example, guests in .invalid. */
const RESERVED = /\.(?:example|invalid|test|localhost)$/;

const keyed = (value: string) => createHmac('sha256', authSecret).update(value).digest('hex');

/** Notes the mail first and counts then, so that of many requests at the same moment not one too many gets through. */
async function mayMail(email: string, visitor: string): Promise<boolean> {
  const [id, to_hash, made_from] = [randomUUID(), keyed(email), keyed(visitor)];
  const since = (ms: number) => new Date(Date.now() - ms);
  await db.delete(sentMail).where(lt(sentMail.created_at, since(24 * HOUR_MS)));
  await db.insert(sentMail).values({ id, to_hash, made_from });
  const inHour = gt(sentMail.created_at, since(HOUR_MS));
  const counted = await Promise.all([and(eq(sentMail.to_hash, to_hash), inHour), and(eq(sentMail.made_from, made_from), inHour), undefined]
    .map(async (where) => (await db.select({ mails: count() }).from(sentMail).where(where))[0]!.mails));
  const isFine = counted[0]! <= RESET_LIMITS.address && counted[1]! <= RESET_LIMITS.visitor && counted[2]! <= RESET_LIMITS.site;
  if (!isFine) await db.delete(sentMail).where(eq(sentMail.id, id));
  return isFine;
}

async function sendLink(email: string, visitor: string): Promise<void> {
  if (RESERVED.test(email)) return;
  const [known] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  if (known && await mayMail(email, visitor)) await auth.api.requestPasswordReset({ body: { email } });
}

const askSchema = z.object({ email: z.email().max(200) });

/**
 * "Forgot your password?" The answer goes out before anything is looked up. So neither its words nor its time tell whether the
 * address has an account, and a target for the link that somebody sends along is never read.
 */
export async function askForReset(request: Request): Promise<Response> {
  if (!canSend()) return Response.json({ code: 'NOT_FOUND', message: 'Not found' }, { status: 404 });
  const asked = askSchema.safeParse(await readJson(request));
  if (!asked.success) return Response.json({ code: 'INVALID_EMAIL', message: 'Invalid email' }, { status: 400 });
  const visitor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  waitUntil(sendLink(asked.data.email.toLowerCase(), visitor).catch((error) => logFault('Mail for a new password', error)));
  return Response.json({ status: true });
}
