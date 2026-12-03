import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testMatch: ['dynamic-brand-support.spec.js'],
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  reporter: 'list',
  outputDir: './test-results/dynamic-brand-release',
  use: {
    baseURL: process.env.VELVET_PREVIEW_URL || 'http://127.0.0.1:4183',
    channel: 'chrome',
    headless: true,
    trace: 'retain-on-failure',
  },
});
