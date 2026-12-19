import { defineConfig, devices } from '@playwright/test';

const base = process.env.SITE_BASE || '/abhinav-profile/';
const local = `http://127.0.0.1:4321${base}`;
/** Set by `make integration` to test a deployed site instead of the local build. */
const deployed = process.env.SITE_URL;

/** Runs against the production build in dist/, which `make e2e` builds first, or against SITE_URL. */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: deployed || local },
  webServer: deployed
    ? undefined
    : { command: 'npx astro preview --host 127.0.0.1 --ignore-lock', url: local, reuseExistingServer: false },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'iphone', use: { ...devices['iPhone 15'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],
});
