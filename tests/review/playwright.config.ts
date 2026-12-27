import { defineConfig } from '@playwright/test';
import { findCachedChromium } from '../ui/fixtures';

export default defineConfig({
  testDir: '.',
  testMatch: ['merged-bill.spec.ts', 'freeze-pages.spec.ts', 'last-demo.spec.ts', 'round74-screen.spec.ts'],
  use: {
    baseURL: process.env.UI_URL ?? 'http://127.0.0.1:3001',
    launchOptions: { executablePath: findCachedChromium() },
  },
});
