import { createHash } from 'node:crypto';

export const ASSISTANT_SCOPE = 'mcp:tools';
export const ASSISTANT_ACCESS_PREFIX = 'twg-oauth-access_';
export const ASSISTANT_REFRESH_PREFIX = 'twg-oauth-refresh_';
export const ASSISTANT_LOGIN = '/assistant-sign-in';
export const ASSISTANT_CONSENT = '/assistant-consent';

export const assistantOrigin = new URL(
  process.env.BETTER_AUTH_URL || `http://127.0.0.1:${process.env.PORT || '3000'}`,
).origin;
export const assistantResource = `${assistantOrigin}/mcp`;
export const assistantMetadata = `${assistantOrigin}/.well-known/oauth-protected-resource/mcp`;

export const digestOAuthToken = (token: string) => createHash('sha256').update(token).digest('hex');

export function loopbackRedirect(uri: URL): boolean {
  return uri.hostname === 'localhost' || uri.hostname === '127.0.0.1';
}

export function assistantRedirect(uri: string): URL | null {
  try {
    const parsed = new URL(uri);
    if (parsed.username || parsed.password || uri.includes('#')) return null;
    return parsed.protocol === 'https:' || (parsed.protocol === 'http:' && loopbackRedirect(parsed)) ? parsed : null;
  } catch {
    return null;
  }
}

/** Native clients may pick a loopback port. The scheme, host, path and query still must match exactly. */
export function matchesAssistantRedirect(requested: string, registered: readonly string[]): boolean {
  const url = assistantRedirect(requested);
  if (!url) return false;
  if (registered.includes(requested)) return true;
  if (!loopbackRedirect(url)) return false;
  url.port = '';
  return registered.some((candidate) => {
    const original = assistantRedirect(candidate);
    if (!original || !loopbackRedirect(original)) return false;
    original.port = '';
    return original.href === url.href;
  });
}
