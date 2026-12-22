import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    include: ['tests/**/*.test.ts'],
    // blackbox needs a running server, tests/ui runs in Playwright
    exclude: ['tests/blackbox/**', 'tests/ui/**', 'node_modules/**'],
    env: { TWIGGY_DB: 'pglite' },
  },
});
