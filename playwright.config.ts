import { defineConfig, devices } from '@playwright/test'
import dotenv from 'dotenv'
import path from 'path'

// Load test env vars for the backend
dotenv.config({ path: path.resolve(__dirname, 'backend/.env.test') })

export default defineConfig({
  testDir: './e2e/tests',
  outputDir: './e2e/test-results',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: 'html',

  timeout: 60000,

  use: {
    baseURL: 'http://localhost:5174',
    trace: 'on-first-retry',
    actionTimeout: 15000,
    navigationTimeout: 30000,
  },

  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  webServer: [
    {
      // Backend — test instance on port 3001, never reuse dev server
      command: 'npm run dev:backend',
      url: 'http://localhost:3001/health',
      reuseExistingServer: false,
      env: {
        ...process.env,
        NODE_ENV: 'test',
      },
    },
    {
      // Frontend — test instance on port 5174 (separate from dev's 5173)
      // Set PLAYWRIGHT_REUSE_SERVER=true in your shell only when you want to
      // deliberately reuse an already-running frontend (e.g. rapid local iteration).
      // CI and normal test runs should always start fresh.
      command: 'npm run dev:frontend',
      url: 'http://localhost:5174',
      reuseExistingServer: process.env.PLAYWRIGHT_REUSE_SERVER === 'true',
      env: {
        ...process.env,
        VITE_PORT: '5174',
        VITE_API_PORT: '3001',
      },
    },
  ],
})
