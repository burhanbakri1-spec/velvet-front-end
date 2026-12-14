import { defineConfig } from '@playwright/test';

// Real-browser verification of bundle visibility vs purchase readiness.
// Needs a storefront build served at VELVET_PREVIEW_URL and its API at VELVET_API_URL.
export default defineConfig({
  testDir: './e2e',
  testMatch: ['bundle-visibility.spec.js'],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 2,
  reporter: 'list',
  outputDir: './test-results/bundle-visibility',
  use: {
    baseURL: process.env.VELVET_PREVIEW_URL || 'http://127.0.0.1:5603',
    channel: 'chrome',
    headless: true,
    trace: 'retain-on-failure',
  },
});
