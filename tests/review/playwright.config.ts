import { defineConfig } from '@playwright/test';
import { findCachedChromium } from '../ui/fixtures';

export default defineConfig({
  testDir: '.',
  testMatch: 'merged-bill.spec.ts',
  use: {
    baseURL: 'http://127.0.0.1:3001',
    launchOptions: { executablePath: findCachedChromium() },
  },
});
