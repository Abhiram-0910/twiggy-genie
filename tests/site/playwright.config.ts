import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  use: { baseURL: process.env.UI_URL ?? 'http://127.0.0.1:3003' },
});
