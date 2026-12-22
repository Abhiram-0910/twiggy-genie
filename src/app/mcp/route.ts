import { renameInMessage } from '@/server/aliases';
import { authenticate, mcpHandler } from '@/server/mcp';

export const maxDuration = 30;

async function serve(request: Request): Promise<Response> {
  const login = await authenticate(request);
  if (login instanceof Response) return login;
  if (request.method !== 'POST') return mcpHandler.fetch(request, { authInfo: login });
  let message: unknown;
  try {
    message = await request.json();
  } catch {
    return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'The body is not JSON' } }, { status: 400 });
  }
  return mcpHandler.fetch(request, { authInfo: login, parsedBody: renameInMessage(message) });
}

export { serve as DELETE, serve as GET, serve as POST };
