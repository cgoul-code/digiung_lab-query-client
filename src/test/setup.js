import '@testing-library/jest-dom/vitest'
import { afterAll, afterEach, beforeAll, vi } from 'vitest'
import { cleanup } from '@testing-library/react'
import { server } from './mocks/server.js'

// Fail loudly on any request without a handler: a new endpoint in App.jsx
// should get a realistic mock in src/test/mocks/handlers.js.
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  cleanup()
  server.resetHandlers()
  window.localStorage.clear()
  vi.restoreAllMocks()
})
afterAll(() => server.close())

// jsdom lacks these; the app calls them for smooth scrolling.
window.scrollTo = () => {}
Element.prototype.scrollIntoView = () => {}
