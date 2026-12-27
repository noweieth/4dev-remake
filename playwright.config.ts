import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  timeout: 30000,
  expect: { timeout: 6000 },
  workers: 3,
  fullyParallel: true,
  webServer: {
    command:
      'node node_modules/vite/bin/vite.js preview --port 4181 --host 127.0.0.1 --strictPort --bypass-lock',
    url: 'http://127.0.0.1:4181',
    reuseExistingServer: false,
  },
  use: {
    baseURL: 'http://127.0.0.1:4181',
    contextOptions: { reducedMotion: 'reduce' },
    serviceWorkers: 'block',
    trace: 'off',
    screenshot: 'off',
    video: 'off',
    actionTimeout: 5000,
  },
})
