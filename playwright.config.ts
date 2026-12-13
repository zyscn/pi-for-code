import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/ui', timeout: 20000, fullyParallel: true, workers: 2,
  use: { baseURL: 'http://127.0.0.1:4318', browserName: 'chromium', viewport: { width: 390, height: 860 } },
  webServer: [
    { command: 'node scripts/preview.mjs', url: 'http://127.0.0.1:4318', reuseExistingServer: false },
    { command: 'node --import tsx tests/fixtures/remote-preview.ts', url: 'http://127.0.0.1:4319', reuseExistingServer: false }
  ],
  reporter: [['list']]
});
