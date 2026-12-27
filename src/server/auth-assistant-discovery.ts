import { auth } from './auth';

const inspectorOrigins = new Set(['http://localhost:6274', 'http://127.0.0.1:6274', 'http://[::1]:6274']);

export async function assistantDiscovery(request: Request): Promise<Response> {
  const response = await auth.handler(request);
  const headers = new Headers(response.headers);
  const origin = request.headers.get('origin');
  headers.append('vary', 'Origin');
  if (origin && inspectorOrigins.has(origin)) {
    headers.set('access-control-allow-origin', origin);
  }
  if (request.method === 'HEAD' || !response.ok) {
    return new Response(response.body, { status: response.status, headers });
  }
  const metadata = await response.json() as Record<string, unknown>;
  // Advertise the endpoints and authentication schemes opened by this app.
  for (const key of Object.keys(metadata)) {
    if (/^(?:introspection_|revocation_|dpop_)/.test(key)) delete metadata[key];
  }
  return Response.json(metadata, { headers });
}
