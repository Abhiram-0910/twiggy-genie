import { verifyOAuthQueryParams } from '@better-auth/oauth-provider';
import { eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { oauthClient } from '@/db/schema';
import { authSecret } from './auth';
import { assistantName } from './auth-assistant-connections';
import { assistantRedirect, loopbackRedirect } from './auth-assistant-config';

export async function assistantPrompt(input: Record<string, string | string[] | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) {
    for (const entry of typeof value === 'string' ? [value] : value ?? []) params.append(key, entry);
  }
  const query = params.toString();
  if (!await verifyOAuthQueryParams(query, authSecret)) return null;
  const clientId = params.get('client_id');
  const address = assistantRedirect(params.get('redirect_uri') ?? '');
  if (!clientId || !address) return null;
  const [client] = await db.select({
    name: oauthClient.name, disabled: oauthClient.disabled, discovery: oauthClient.clientDiscoveryId,
  }).from(oauthClient).where(eq(oauthClient.clientId, clientId));
  if (!client || client.disabled) return null;
  return {
    query, name: assistantName(client.name), host: address.host, local: loopbackRedirect(address),
    ...(client.discovery === 'cimd' && { metadataHost: new URL(clientId).host }),
  };
}
