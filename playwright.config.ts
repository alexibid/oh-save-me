import { defineConfig } from '@playwright/test';
import { basePlaywrightConfig, E2E_SERVER_TIMEOUT } from '../../tools/playwright/playwright.base';
import { e2ePort } from '../../tools/playwright/free-port';

const E2E_PORT = e2ePort(4201);
const BASE_URL = `http://localhost:${E2E_PORT}`;

export default defineConfig({
  ...basePlaywrightConfig,
  testDir: './e2e',
  use: {
    ...basePlaywrightConfig.use,
    baseURL: BASE_URL,
  },
  webServer: {
    command: `npx nx run oh-save-me:serve-e2e --port=${E2E_PORT}`,
    cwd: '../..',
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: E2E_SERVER_TIMEOUT,
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
