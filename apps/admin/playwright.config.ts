import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testMatch: '{acceptance,test}/**/*.spec.ts',
  outputDir: 'build/test-results',
  // Each worker has its own database, server and web application.
  fullyParallel: true,
  workers: 3,
  // A test that passes only on the second attempt hides a bug.
  retries: 0,
  timeout: 60_000,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    // A small phone. Width decides more here than the operating system.
    viewport: { width: 360, height: 640 },
    locale: 'ar',
    trace: 'retain-on-failure',
  },
});
