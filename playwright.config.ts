import { defineConfig, devices } from '@playwright/test';

// Browser smoke tests run against the production build (`vite preview`), so
// they exercise exactly what GitHub Pages would serve.
const PORT = 4173;

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // CI draws with software WebGL on small CPUs, so the game runs slower than real time: waits get room there (tests/e2e/slow.ts
  // stretches the explicit ones the same way).
  timeout: process.env.CI ? 120_000 : 30_000,
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  // One browser at a time on CI: each test renders WebGL in software (SwiftShader), and two at once
  // on the small runner slowed the game below real time, so real-time waits timed out.
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
    launchOptions: {
      // Software WebGL so headless runs (CI, cloud) can render the WebGL canvas.
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'mobile-chromium',
      // One device pixel per CSS pixel on CI: the phone's 2.6x density made software rendering about seven times heavier, for no extra coverage.
      use: { ...devices['Pixel 7 landscape'], ...(process.env.CI ? { deviceScaleFactor: 1 } : {}) },
    },
  ],
  webServer: {
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
