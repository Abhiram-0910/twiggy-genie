import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { timedFetch } from '@/components/lib/timed-fetch';

const server = createServer((request, response) => {
  response.writeHead(200, { 'content-type': 'application/json' });
  response.write('{"ok":');
  if (request.url === '/whole') response.end('true}');
});
const at = (path: string) => `http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`;
beforeAll(() => new Promise<void>((done) => void server.listen(0, '127.0.0.1', done)));
afterAll(() => {
  server.closeAllConnections();
  server.close();
});

it('gives a whole answer on', async () => {
  const res = await timedFetch(at('/whole'), {}, 2_000);
  expect('response' in res && await res.response.json()).toEqual({ ok: true });
});
it('ends an answer that begins and then stands still', async () => {
  expect(await timedFetch(at('/half'), {}, 200)).toMatchObject({ timedOut: true });
});
