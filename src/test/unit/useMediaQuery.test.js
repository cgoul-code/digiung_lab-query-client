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
