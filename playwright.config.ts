import { defineConfig, devices } from '@playwright/test';

const base = process.env.SITE_BASE || '/abhinav-profile/';

/** Runs against the production build in dist/. `make e2e` builds it first. */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: `http://127.0.0.1:4321${base}` },
  webServer: {
    command: 'npx astro preview --host 127.0.0.1',
    url: `http://127.0.0.1:4321${base}`,
    reuseExistingServer: false,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'iphone', use: { ...devices['iPhone 15'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],
});
