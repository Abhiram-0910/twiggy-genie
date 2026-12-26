import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV === 'development';

// 'unsafe-inline' is needed because static pages cannot carry a nonce; React uses eval only in development.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https://tiles.openfreemap.org",
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  // The voice talks to Google Live API directly; the order map loads tiles from OpenFreeMap.
  "connect-src 'self' wss://generativelanguage.googleapis.com https://tiles.openfreemap.org",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const config: NextConfig = {
  // PGlite loads its WASM file from its own folder, so it must not be bundled.
  serverExternalPackages: ['@electric-sql/pglite'],
  headers: async () => [{
    source: '/(.*)',
    headers: [
      { key: 'Content-Security-Policy', value: contentSecurityPolicy },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    ],
  }],
};

export default config;
