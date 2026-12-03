import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    include: ['src/**/*.test.{js,jsx}'],
    css: false,
    // The app reads its API base from here; MSW answers on this host.
    env: { VITE_API_BASE_URL: 'http://api.test' },
    testTimeout: 15000,
  },
})
