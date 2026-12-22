import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/ui',
  use: { baseURL: process.env.UI_URL ?? 'http://localhost:3002' },
});
