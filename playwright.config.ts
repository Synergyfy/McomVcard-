import { defineConfig } from '@playwright/test'

const WEB = process.env.WEB_URL || 'http://localhost:9023'

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: WEB,
    headless: true,
    /* Use the system Chrome and avoid downloading a second browser. Override
       with CHROME_PATH when the host keeps Chrome somewhere else. */
    channel: process.env.CHROME_PATH ? undefined : 'chrome',
    launchOptions: process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : undefined,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  outputDir: 'test-results/artifacts',
})
