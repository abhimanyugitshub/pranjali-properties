import { defineConfig, devices } from '@playwright/test';

const publicPort = Number(process.env.PLAYWRIGHT_PORT ?? '3212');
const fixturePort = 3211;
const backendPort = 3213;
const baseURL = `http://127.0.0.1:${publicPort}`;
const fixtureURL = `http://127.0.0.1:${fixturePort}`;
const channel = process.env.PLAYWRIGHT_CHANNEL;
const publicServer = process.env.PLAYWRIGHT_USE_BUILD === '1' ? 'start' : 'dev';

export default defineConfig({
  testDir: './tests',
  use: { baseURL, channel, trace: 'retain-on-failure' },
  timeout: 60_000,
  expect: { timeout: 15_000 },
  projects: [
    { name: 'desktop', testMatch: 'public-site.spec.ts', use: { ...devices['Desktop Chrome'] } },
    { name: 'tablet', testMatch: 'public-site.spec.ts', use: { ...devices['Desktop Chrome'], viewport: { width: 820, height: 1100 }, hasTouch: true } },
    { name: 'mobile', testMatch: 'public-site.spec.ts', use: { ...devices['Pixel 7'] } },
    { name: 'fixture-desktop', testMatch: 'fixture-site.spec.ts', use: { ...devices['Desktop Chrome'], baseURL: fixtureURL } },
    { name: 'fixture-mobile', testMatch: 'fixture-site.spec.ts', use: { ...devices['Pixel 7'], baseURL: fixtureURL } },
    { name: 'backend', testMatch: 'backend-site.spec.ts', use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${backendPort}` } },
  ],
  workers: 2,
  webServer: [
    { command: `npm run ${publicServer} -- --hostname 127.0.0.1 --port ${publicPort}`, url: baseURL, env: { SUPABASE_URL: '', SUPABASE_PUBLISHABLE_KEY: '', SUPABASE_SECRET_KEY: '', SUPABASE_REQUIRED: '0', APP_ORIGIN: '' }, timeout: 120_000 },
    { command: `node tests/fixture-server.mjs ${fixturePort}`, url: `${fixtureURL}/properties/fixture-detailed-property`, timeout: 120_000 },
    { command: `node tests/backend/browser-server.mjs ${backendPort}`, url: `http://127.0.0.1:${backendPort}/properties`, timeout: 120_000 },
  ],
});
