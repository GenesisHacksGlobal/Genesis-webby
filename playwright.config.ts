import { defineConfig, devices } from '@playwright/test'

/**
 * Cross-browser regression suite for genesishacks.com (audit of 19 Dec 2026, pages 19 and 25).
 * How to run it, and what each spec checks: tests/README.md.
 *
 * Local: builds the site and serves dist/ on PLAYWRIGHT_PORT (default 4173) the way Vercel does, with
 * its headers, redirects and 404s (tests/browsers/vercel-preview.config.mts). A server already on
 * that port is reused, build and all: stop it first to test new code.
 * Remote: set PLAYWRIGHT_BASE_URL (production or a Vercel preview) and no server is started.
 */
const PORT = Number(process.env.PLAYWRIGHT_PORT || 4173)
const REMOTE = process.env.PLAYWRIGHT_BASE_URL?.replace(/\/+$/, '')
const BASE_URL = REMOTE || `http://localhost:${PORT}`
const CI = !!process.env.CI

/** The audit's desktop width (1440 px) for every desktop engine, so screenshots compare across engines. */
const DESKTOP = { width: 1440, height: 900 }

export default defineConfig({
  testDir: './tests/browsers',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  // Each route test scrolls a whole page twice; the home page runs WebGL on desktop.
  timeout: 180_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'off',
    screenshot: 'off',
    video: 'off',
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: DESKTOP } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: DESKTOP } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: DESKTOP } },
    { name: 'iPhone 14', use: { ...devices['iPhone 14'] } },
    { name: 'Pixel 7', use: { ...devices['Pixel 7'] } },
    { name: 'iPad (gen 7)', use: { ...devices['iPad (gen 7)'] } },
  ],
  webServer: REMOTE
    ? undefined
    : {
        command: `npm run build && npx vite preview --config tests/browsers/vercel-preview.config.mts --port ${PORT} --strictPort`,
        url: BASE_URL,
        reuseExistingServer: true,
        timeout: 300_000,
        stdout: 'ignore',
        stderr: 'pipe',
      },
})
