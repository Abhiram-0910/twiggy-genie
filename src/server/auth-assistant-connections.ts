import { randomUUID } from 'node:crypto';
import { and, arrayContains, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import { refuse } from '@/contract';
import { db } from '@/db/client';
import { oauthAccessToken, oauthClient, oauthConsent, oauthRefreshToken, oauthRevocation } from '@/db/schema';
import {
  ASSISTANT_ACCESS_PREFIX, ASSISTANT_REFRESH_PREFIX, ASSISTANT_SCOPE, assistantResource, digestOAuthToken,
} from './auth-assistant-config';

/** The two generations bind an authorization to its connection and to the account's last password reset. */
export async function assistantGeneration(userId: string, clientId: string): Promise<string> {
  const rows = await db.select().from(oauthRevocation)
    .where(and(eq(oauthRevocation.userId, userId), inArray(oauthRevocation.clientId, ['', clientId])));
  const generation = (key: string) => rows.find((row) => row.clientId === key)?.generation ?? 'initial';
  return `${generation('')}:${generation(clientId)}`;
}

export async function activeAssistantConsent(userId: string, clientId: string, referenceId: string | null | undefined) {
  if (!referenceId || referenceId !== await assistantGeneration(userId, clientId)) return false;
  const [consent] = await db.select({ id: oauthConsent.id }).from(oauthConsent)
    .where(and(eq(oauthConsent.userId, userId), eq(oauthConsent.clientId, clientId), eq(oauthConsent.referenceId, referenceId)));
  return consent !== undefined;
}

export async function findAssistantToken(token: string) {
  if (!token.startsWith(ASSISTANT_ACCESS_PREFIX) || token.length > 128) return undefined;
  const [row] = await db.select({
    userId: oauthAccessToken.userId, clientId: oauthAccessToken.clientId,
    referenceId: oauthAccessToken.referenceId, expiresAt: oauthAccessToken.expiresAt,
  }).from(oauthAccessToken).innerJoin(oauthClient, eq(oauthAccessToken.clientId, oauthClient.clientId))
    .where(and(
      eq(oauthAccessToken.token, digestOAuthToken(token.slice(ASSISTANT_ACCESS_PREFIX.length))),
      gt(oauthAccessToken.expiresAt, new Date()), isNull(oauthAccessToken.revoked), isNull(oauthAccessToken.confirmation),
      sql`${oauthClient.disabled} is not true`, arrayContains(oauthAccessToken.scopes, [ASSISTANT_SCOPE]),
      eq(oauthAccessToken.resources, [assistantResource]),
    ));
  if (!row?.userId || !row.expiresAt || !await activeAssistantConsent(row.userId, row.clientId, row.referenceId)) return undefined;
  return { userId: row.userId, expiresAt: row.expiresAt };
}

export async function isCurrentAssistantRefresh(token: string) {
  if (!token.startsWith(ASSISTANT_REFRESH_PREFIX) || token.length > 128) return false;
  const [row] = await db.select({
    userId: oauthRefreshToken.userId, clientId: oauthRefreshToken.clientId, referenceId: oauthRefreshToken.referenceId,
  }).from(oauthRefreshToken).where(eq(oauthRefreshToken.token, digestOAuthToken(token.slice(ASSISTANT_REFRESH_PREFIX.length))));
  return row !== undefined && await activeAssistantConsent(row.userId, row.clientId, row.referenceId);
}

export async function listAssistantConnections(userId: string) {
  const rows = await db.select({
    id: oauthConsent.id, clientId: oauthConsent.clientId, referenceId: oauthConsent.referenceId,
    name: oauthClient.name, added: oauthConsent.createdAt,
  }).from(oauthConsent).innerJoin(oauthClient, eq(oauthConsent.clientId, oauthClient.clientId))
    .where(and(eq(oauthConsent.userId, userId), arrayContains(oauthConsent.scopes, [ASSISTANT_SCOPE])));
  const current = await Promise.all(rows.map(async ({ id, clientId, referenceId, name, added }) => (
    referenceId === await assistantGeneration(userId, clientId)
      ? { id, name: assistantName(name), added_at: added?.toISOString() ?? null }
      : null
  )));
  return { ok: true as const, assistants: current.filter((entry) => entry !== null) };
}

export function assistantName(name: string | null | undefined) {
  return name?.replace(/[\p{C}]/gu, '').trim().slice(0, 120) || 'Unnamed assistant';
}

/** The generation also blocks codes and tokens that were already being issued when the revocation was saved. */
async function revokeConnection(userId: string, connectionId?: string) {
  return db.transaction(async (tx) => {
    const [connection] = connectionId ? await tx.select({ clientId: oauthConsent.clientId }).from(oauthConsent)
      .where(and(eq(oauthConsent.userId, userId), eq(oauthConsent.id, connectionId))).for('update') : [];
    if (connectionId && !connection) return false;
    const clientId = connection?.clientId ?? '';
    const generation = randomUUID();
    await tx.insert(oauthRevocation).values({ userId, clientId, generation }).onConflictDoUpdate({
      target: [oauthRevocation.userId, oauthRevocation.clientId], set: { generation },
    });
    await tx.delete(oauthConsent).where(and(eq(oauthConsent.userId, userId), clientId ? eq(oauthConsent.clientId, clientId) : undefined));
    await tx.delete(oauthAccessToken).where(and(eq(oauthAccessToken.userId, userId), clientId ? eq(oauthAccessToken.clientId, clientId) : undefined));
    await tx.delete(oauthRefreshToken).where(and(eq(oauthRefreshToken.userId, userId), clientId ? eq(oauthRefreshToken.clientId, clientId) : undefined));
    return true;
  });
}

export async function endAssistantConnection(userId: string, id: string) {
  if (!await revokeConnection(userId, id)) return refuse('NOT_FOUND', 'This assistant connection could not be found.');
  return { ok: true as const };
}

export const endAllAssistantAccess = (userId: string) => revokeConnection(userId);
