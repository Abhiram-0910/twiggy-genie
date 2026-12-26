import { expect } from 'vitest';
import { serveMcp } from '@/server/mcp';

export async function callMcp(token: string, name: string, args: object = {}) {
  const response = await serveMcp(new Request('http://localhost/mcp', {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  }));
  const text = await response.text();
  const data = response.headers.get('content-type')?.includes('text/event-stream') ? text.match(/^data: (.+)$/m)?.[1] : text;
  expect(data).toBeTruthy();
  return JSON.parse(data!).result.structuredContent;
}
