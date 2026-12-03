// The breakpoint hook: follows matchMedia, and falls back to the desktop
// layout where there is none (jsdom).
import { describe, it, expect, afterEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { NARROW_QUERY, useMediaQuery, useNarrow } from '../../hooks/useMediaQuery.js'

function fakeMatchMedia(matches) {
  const listeners = new Set()
  const state = { matches }
  window.matchMedia = (query) => ({
    media: query,
    get matches() { return state.matches },
    addEventListener: (_, fn) => listeners.add(fn),
    removeEventListener: (_, fn) => listeners.delete(fn),
  })
  return {
    set(next) { state.matches = next; listeners.forEach(fn => fn()) },
    listeners,
  }
}

describe('useMediaQuery', () => {
  afterEach(() => { delete window.matchMedia })

  it('is false without matchMedia', () => {
    const { result } = renderHook(() => useNarrow())
    expect(result.current).toBe(false)
  })

  it('follows the media list and unsubscribes on unmount', () => {
    const mm = fakeMatchMedia(true)
    const { result, unmount } = renderHook(() => useMediaQuery(NARROW_QUERY))
    expect(result.current).toBe(true)
    act(() => mm.set(false))
    expect(result.current).toBe(false)
    unmount()
    expect(mm.listeners.size).toBe(0)
  })
})

describe('useSidebarOpen', () => {
  it('starts closed on small screens and leaves the desktop choice alone', async () => {
    const { useSidebarOpen } = await import('../../hooks/useSidebarOpen.js')
    const { SIDEBAR_STORAGE_KEY } = await import('../../lib/storage.js')
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, '1')
    const { result, rerender } = renderHook(({ compact }) => useSidebarOpen(compact), { initialProps: { compact: true } })
    expect(result.current[0]).toBe(false)
    act(() => result.current[1](true))
    expect(result.current[0]).toBe(true)
    act(() => result.current[1](false))
    expect(window.localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe('1')
    rerender({ compact: false })
    expect(result.current[0]).toBe(true)
  })

  it('an open drawer does not come back by itself after a resize to wide and back (review D #10)', async () => {
    const { useSidebarOpen } = await import('../../hooks/useSidebarOpen.js')
    const { result, rerender } = renderHook(({ compact }) => useSidebarOpen(compact), { initialProps: { compact: true } })
    act(() => result.current[1](true))
    expect(result.current[0]).toBe(true)
    rerender({ compact: false })
    rerender({ compact: true })
    expect(result.current[0]).toBe(false)
  })
})
