import { defineConfig } from 'vitest/config';

// Talks to a running app over HTTP only. BLACKBOX_URL chooses which one, default http://localhost:3000.
export default defineConfig({
  test: { include: ['tests/blackbox/**/*.test.ts'], testTimeout: 30_000 },
});
