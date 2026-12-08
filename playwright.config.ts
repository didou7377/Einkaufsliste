import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT) || 4319;
const baseURL = `http://127.0.0.1:${port}/`;
// Must match releaseServerUrl() in tests/e2e/pwa.spec.ts.
const releasePort = port + 1;
const RELEASE_SERVER_URL = `http://127.0.0.1:${releasePort}/`;

export default defineConfig({
  testDir: 'tests/e2e',
  // Every run empties its output directory; concurrent runs need separate ones (E2E_OUTPUT_DIR).
  outputDir: process.env.E2E_OUTPUT_DIR || 'test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL,
    // Recording a trace for every test made context teardown fail sporadically with ENOENT.
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'iPhone SE',
      use: { ...devices['iPhone SE'], viewport: { width: 375, height: 667 } },
    },
    {
      name: 'iPhone 15 Pro Max',
      use: { ...devices['iPhone 15 Pro Max'] },
    },
    {
      name: 'Desktop Chrome',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'npm run build && npm run preview',
      url: baseURL,
      env: { PORT: String(port) },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: 'node tests/e2e/support/release-server.mjs',
      url: RELEASE_SERVER_URL,
      env: { PORT: String(releasePort) },
      reuseExistingServer: false,
    },
  ],
});
