import { defineConfig, devices } from '@playwright/test'

// Starts a test API (Backend/scripts/e2e-server.js: in-memory database, sample products, one
// shopper) and production builds of the storefront and admin panel, then runs tests/ in Chromium.
// Ports: API 4180, storefront 4181, admin 4182.
export const API = 'http://localhost:4180'
export const SHOP = 'http://localhost:4181'
export const ADMIN = 'http://localhost:4182'

const app = (dir, port) => ({
  command: `npm run build && npx vite preview --port ${port} --strictPort`,
  cwd: `../${dir}`,
  env: { VITE_BACKEND_URL: API },
  url: `http://localhost:${port}`,
  reuseExistingServer: !process.env.CI,
  timeout: 180 * 1000,
})

export default defineConfig({
  testDir: './tests',
  timeout: 60 * 1000,
  expect: { timeout: 10 * 1000 },
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      // E2E_CHANNEL=chrome uses the installed Chrome instead of Playwright's download
      use: { ...devices['Desktop Chrome'], channel: process.env.E2E_CHANNEL || undefined },
    },
  ],
  webServer: [
    {
      command: 'node scripts/e2e-server.js',
      cwd: '../Backend',
      url: `${API}/health`,
      reuseExistingServer: !process.env.CI,
      // The first run downloads a MongoDB binary
      timeout: 300 * 1000,
    },
    app('frontend', 4181),
    app('admin', 4182),
  ],
})
