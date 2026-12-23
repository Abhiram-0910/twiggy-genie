import { appendFileSync } from 'node:fs';

// Capture the JSON-RPC method only. Authorization, argument values and response bodies stay out of the artifact.
const wire = process.env.TWIGGY_INSPECTOR_WIRE;
if (wire) {
  const fetch = globalThis.fetch;
  globalThis.fetch = async (input, options) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.origin === 'http://127.0.0.1:3001' && url.pathname === '/mcp') {
      const body = options?.body ?? (input instanceof Request && input.method === 'POST' ? await input.clone().text() : null);
      if (typeof body === 'string' && body) {
        const message = JSON.parse(body);
        if (typeof message.method === 'string') appendFileSync(wire, message.method + '\n');
      }
    }
    return fetch(input, options);
  };
}
