import { defineConfig } from 'vitest/config';

// Talks to a running app over HTTP only. BASE_URL (or BLACKBOX_URL) chooses which one.
// Vitest overwrites BASE_URL inside the tests, so the address is read here and handed on as BLACKBOX_URL.
const BLACKBOX_URL = process.env.BASE_URL ?? process.env.BLACKBOX_URL ?? 'http://localhost:3000';

export default defineConfig({
  test: { include: ['tests/blackbox/**/*.test.ts'], testTimeout: 30_000, env: { BLACKBOX_URL } },
});
