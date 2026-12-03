import { defineConfig, devices } from '@playwright/test'
import { API_BASE } from './src/test/mocks/fixtures.js'

const PORT = 4179

// Smoke tests against a production build served by `vite preview`. The build
// points at API_BASE (a host that does not exist); every API call is answered
// by page.route() in the tests, so no backend is needed.
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.js',
  timeout: 30_000,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
    ...devices['Desktop Chrome'],
  },
  webServer: {
    command: `npx vite build --outDir e2e/.dist --emptyOutDir && npx vite preview --outDir e2e/.dist --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    env: { VITE_API_BASE_URL: API_BASE },
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
