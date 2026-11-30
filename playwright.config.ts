import { defineConfig, devices } from '@playwright/test'

const requestedChannel = process.env.PW_CHANNEL || 'chrome'
const channel = requestedChannel === 'bundled' || requestedChannel === 'none' ? undefined : requestedChannel

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 180_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.PW_BASE_URL || 'http://127.0.0.1:4173',
    channel,
    headless: true,
    acceptDownloads: true,
    trace: 'retain-on-failure',
    viewport: { width: 1440, height: 1200 },
  },
  webServer: {
    command: 'pnpm preview --port 4173 --strictPort --host 127.0.0.1',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], channel },
    },
  ],
})
