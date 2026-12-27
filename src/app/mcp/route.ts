import { serveMcp } from '@/server/mcp';

export const maxDuration = 30;

const inspectorOrigins = new Set(['http://localhost:6274', 'http://127.0.0.1:6274', 'http://[::1]:6274']);

function inspectorHeaders(request: Request) {
  const headers = new Headers({ vary: 'Origin' });
  const origin = request.headers.get('origin');
  if (origin && inspectorOrigins.has(origin)) {
    headers.set('access-control-allow-origin', origin);
    headers.set('access-control-expose-headers', 'Mcp-Session-Id, MCP-Protocol-Version, WWW-Authenticate');
  }
  return headers;
}

export function OPTIONS(request: Request) {
  const headers = inspectorHeaders(request);
  if (!headers.has('access-control-allow-origin')) return new Response(null, { status: 403, headers });
  headers.set('access-control-allow-methods', 'GET, POST, DELETE, OPTIONS');
  headers.set('access-control-allow-headers', 'Authorization, Content-Type, Mcp-Session-Id, MCP-Protocol-Version, Mcp-Method, Mcp-Name, Last-Event-ID');
  return new Response(null, { status: 204, headers });
}

async function handle(request: Request) {
  if (request.method === 'GET' && !request.headers.has('authorization')
    && request.headers.get('accept')?.split(',').some((part) => {
      const [type, ...options] = part.toLowerCase().split(';').map((value) => value.trim());
      return type === 'text/html' && !options.some((option) => /^q\s*=\s*0(?:\.0*)?$/.test(option));
    })) {
    return new Response(null, { status: 307, headers: { location: '/assistants', vary: 'Accept, Authorization' } });
  }
  const response = await serveMcp(request);
  const headers = new Headers(response.headers);
  for (const [name, value] of inspectorHeaders(request)) {
    if (name === 'vary') headers.append(name, value);
    else headers.set(name, value);
  }
  return new Response(response.body, { status: response.status, headers });
}

export { handle as DELETE, handle as GET, handle as POST };
