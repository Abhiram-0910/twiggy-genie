import assert from 'node:assert/strict';
import { request } from 'node:http';
import { test } from 'node:test';
import { accepted, cart, confirmation, diner, noOrder, orderId, preview, refused } from './mcp.mjs';

const base = new URL(process.env.HIDDEN_BASE_URL ?? 'http://127.0.0.1:3001');
assert.equal(base.hostname, '127.0.0.1', 'the deliberately interrupted socket runs only on the local test server');

async function brokenView() {
  const profile = { city: 'Bengaluru', diet: 'veg', allergens: [] };
  const issue = await fetch(new URL('/api/eval/token', base), {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(profile),
  });
  assert.equal(issue.status, 200);
  const { token } = await issue.json();
  const call = async (name, args = {}) => {
    const res = await fetch(new URL('/mcp', base), {
      method: 'POST', headers: headers(token), body: rpc(name, args),
    });
    const body = await res.text();
    const data = res.headers.get('content-type')?.includes('text/event-stream') ? body.match(/^data: (.+)$/m)?.[1] : body;
    return JSON.parse(data).result.structuredContent;
  };
  const drop = () => new Promise((resolve, reject) => {
    let reachedServer = false;
    const socket = request(new URL('/mcp', base), {
      method: 'POST', headers: headers(token), agent: false, timeout: 5000,
    });
    socket.on('timeout', () => socket.destroy(new Error('MCP drop test timed out')));
    socket.once('response', (response) => {
      if (response.statusCode !== 200) return socket.destroy(new Error(`Unexpected MCP status ${response.statusCode}`));
      reachedServer = true;
      socket.destroy();
    });
    socket.once('error', (error) => {
      if (error.code !== 'ECONNRESET') reject(error);
    });
    socket.once('close', () => reachedServer ? resolve() : reject(new Error('MCP response headers were not received')));
    socket.end(rpc('view_cart'));
  });
  return { call, drop };
}

const headers = (token) => ({
  authorization: 'Bearer ' + token, 'content-type': 'application/json', accept: 'application/json, text/event-stream',
});
const rpc = (name, args = {}) => JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });

test('closing an MCP socket leaves cart, approval and order private on reconnect with another bearer', async (t) => {
  const first = await brokenView();
  assert.equal((await first.call('add_to_cart', { dish_id: 'D0001' })).ok, true);
  const bill = await first.call('preview_order');
  const placed = await first.call('place_order', { confirmation_id: bill.confirmation_id });
  assert.equal(placed.ok, true);
  assert.equal((await first.call('add_to_cart', { dish_id: 'D0003', quantity: 2 })).ok, true);
  const pending = await first.call('preview_order');
  assert.equal(pending.ok, true);
  await first.drop();

  const other = await diner(t);
  assert.deepEqual(await cart(other), []);
  await noOrder(other);
  assert.equal(accepted(await other.add('D0618'), 'second bearer adds its own dish').item_count, 1);
  refused(await other.place(pending.confirmation_id), 'approval belongs to first user');
  refused(await other.track(placed.order_id), 'order belongs to first user');
  refused(await other.tool('cancel_order', { order: placed.order_id }), 'cancellation belongs to first user');
  assert.deepEqual(await cart(other), [['D0618', 1]]);
  const own = accepted(await other.place(confirmation(await preview(other))), 'second user orders its own cart');
  assert.notEqual(orderId(own), placed.order_id);
  assert.equal((await first.call('track_order', { order_id: placed.order_id })).status, placed.status);
  assert.equal((await first.call('view_cart')).item_count, 2);
});
