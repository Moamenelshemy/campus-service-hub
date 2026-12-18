'use strict';

const path = require('node:path');
const { defineConfig } = require('@playwright/test');

const PORT = 3100;
const DB_FILE = path.join(__dirname, 'data', 'e2e-test.db');

module.exports = defineConfig({
  testDir: './tests/e2e',
  timeout: 30000,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    // Uses an installed browser so no extra download is needed.
    // Set PW_CHANNEL=chrome (or run `npx playwright install chromium` and PW_CHANNEL=) to change it.
    channel: process.env.PW_CHANNEL ?? 'msedge',
    trace: 'retain-on-failure',
  },
  webServer: {
    // Fresh seeded database for every run.
    command: 'node scripts/seed.js && node src/server.js',
    url: `http://127.0.0.1:${PORT}/api/meta`,
    env: { PORT: String(PORT), DB_FILE },
    reuseExistingServer: false,
  },
});
