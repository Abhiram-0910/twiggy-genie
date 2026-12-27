import { z } from 'zod';
import { assistantRedirect, assistantResource } from './auth-assistant-config';
import { isCurrentAssistantRefresh } from './auth-assistant-connections';

const OAUTH = '/api/auth/oauth2';
const AUTHORIZE = `${OAUTH}/authorize`;
const REGISTER = `${OAUTH}/register`;
const TOKEN = `${OAUTH}/token`;
export const ASSISTANT_CONSENT_ENDPOINT = `${OAUTH}/consent`;
const MAX_OAUTH_BODY_BYTES = 16_384;
const SUPPORTED_GRANTS = new Set(['authorization_code', 'refresh_token']);

const registration = z.object({
  client_name: z.string().trim().min(1).max(120).refine((name) => !name.includes('\u0000')).optional(),
  redirect_uris: z.array(z.string().max(2048).refine((uri) => assistantRedirect(uri) !== null)).min(1).max(8),
  token_endpoint_auth_method: z.enum(['none', 'client_secret_basic', 'client_secret_post']).optional(),
  grant_types: z.array(z.string().trim().min(1).max(128)).min(1).max(8)
    .transform((grants) => [...new Set(grants.filter((grant) => SUPPORTED_GRANTS.has(grant)))])
    .refine((grants) => grants.includes('authorization_code')).optional(),
  response_types: z.array(z.literal('code')).max(1).optional(),
  application_type: z.enum(['web', 'native']).optional(),
  scope: z.string().max(128).optional(),
});

function refusal(error: string, error_description: string, status = 400) {
  return Response.json({ error, error_description }, { status, headers: { 'cache-control': 'no-store' } });
}

export function isAssistantAuthRoute(method: string, path: string) {
  return method === 'GET' ? path === AUTHORIZE
    : method === 'POST' && [REGISTER, TOKEN, ASSISTANT_CONSENT_ENDPOINT].includes(path);
}

function boundResource(params: URLSearchParams) {
  const resources = params.getAll('resource');
  if (resources.length === 0) params.set('resource', assistantResource);
  return resources.length === 0 || (resources.length === 1 && resources[0] === assistantResource);
}

function withBody(request: Request, body: BodyInit) {
  const headers = new Headers(request.headers);
  headers.delete('content-length');
  return new Request(request.url, { headers, method: request.method, body, signal: request.signal });
}

async function readOAuthBody(request: Request): Promise<string | null> {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let body = '';
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) return body + decoder.decode();
    bytes += chunk.value.byteLength;
    if (bytes > MAX_OAUTH_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    body += decoder.decode(chunk.value, { stream: true });
  }
}

export async function prepareAssistantRequest(request: Request, path: string): Promise<Request | Response> {
  if (path === AUTHORIZE) {
    const url = new URL(request.url);
    if (!boundResource(url.searchParams)) return refusal('invalid_target', 'Use the Twiggy MCP resource.');
    return new Request(url, request);
  }
  if (path === REGISTER) {
    const body = await readOAuthBody(request);
    if (body === null) return refusal('invalid_client_metadata', 'The client metadata is too large.', 413);
    let parsed: unknown;
    try { parsed = JSON.parse(body); } catch { parsed = null; }
    const input = registration.safeParse(parsed);
    if (!input.success) return refusal('invalid_client_metadata', 'Check the client metadata and redirect addresses.');
    return withBody(request, JSON.stringify(input.data));
  }
  if (path === TOKEN) {
    if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/x-www-form-urlencoded') {
      return refusal('invalid_request', 'Send the token request as form data.', 415);
    }
    const body = await readOAuthBody(request);
    if (body === null) return refusal('invalid_request', 'The token request is too large.', 413);
    const form = new URLSearchParams(body);
    if (!boundResource(form)) return refusal('invalid_target', 'Use the Twiggy MCP resource.');
    const refresh = form.get('refresh_token');
    if (form.get('grant_type') === 'refresh_token' && refresh && !await isCurrentAssistantRefresh(refresh)) {
      return refusal('invalid_grant', 'The connection has ended or the refresh token is invalid.');
    }
    return withBody(request, form);
  }
  if (path === ASSISTANT_CONSENT_ENDPOINT) {
    if (request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
      return refusal('invalid_request', 'Send the consent decision as JSON.', 415);
    }
    const body = await readOAuthBody(request);
    return body === null ? refusal('invalid_request', 'The consent decision is too large.', 413) : withBody(request, body);
  }
  return request;
}
