import { defineConfig } from '@playwright/test';
import { findCachedChromium } from '../ui/fixtures';

/** TWIGGY_DB=pglite NODE_OPTIONS=--import=tsx UI_URL=<app> npx playwright test -c tests/voice/playwright.config.ts */
export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  fullyParallel: true,
  use: {
    baseURL: process.env.UI_URL ?? 'http://localhost:3000',
    permissions: ['microphone'],
    // A microphone that beeps and a sound card that is silent, both from Chromium itself.
    launchOptions: { executablePath: findCachedChromium(), args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--disable-audio-output'] },
  },
});
