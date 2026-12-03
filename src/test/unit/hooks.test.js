// The App hooks that hold logic of their own, outside the full-app tests.
import { useFilters } from '../../hooks/useFilters.js'
import { useQueryType } from '../../hooks/useQueryType.js'
import { useServerUrl } from '../../hooks/useServerUrl.js'
import { QUERYTYPE_STORAGE_KEY, SERVER_STORAGE_KEY } from '../../lib/storage.js'
import { describe, it, expect, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'

const json = (body) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })

describe('useFilters', () => {
  const answer = {
    segment: ['Skole', 'Fritid'], malgruppe: ['Unge', 'Foreldre'],
    _entries: [
      { segment: 'Skole', malgruppe: 'Unge' },
      { segment: 'Fritid', malgruppe: 'Foreldre; Unge' },
    ],
  }

  it('applies the draft, narrows the other fields, and removes single values', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(answer))
    const { result } = renderHook(() => useFilters('http://api.test/', 'bank'))
    await waitFor(() => expect(result.current.entries).toHaveLength(2))
    expect(globalThis.fetch.mock.calls[0][0]).toBe('http://api.test/document-store/filter-options?index_name=bank')

    act(() => result.current.handleDraftChange('segment', ['Skole']))
    expect(result.current.cascadingOptions).toEqual({ segment: ['Fritid', 'Skole'], malgruppe: ['Unge'] })
    expect(result.current.activeCount).toBe(0)

    act(() => result.current.setFiltersOpen(true))
    act(() => result.current.applyFilters())
    expect(result.current.activeFilters).toEqual({ segment: ['Skole'] })
    expect(result.current.activeFiltersRef.current).toEqual({ segment: ['Skole'] })
    expect(result.current.filtersOpen).toBe(false)
    expect(result.current.activeCount).toBe(1)

    act(() => result.current.removeValue('segment', 'Skole'))
    expect(result.current.activeFilters).toEqual({})
    expect(result.current.draft).toEqual({ segment: [] })
  })

  it('says so when the options cannot be loaded', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('nope', { status: 502 }))
    const { result } = renderHook(() => useFilters('http://api.test', 'bank'))
    await waitFor(() => expect(result.current.optionsErr).toBe('Kunne ikke laste filtervalg fra serveren'))
  })
})

describe('useQueryType', () => {
  const list = [{ key: 'free' }, { key: 'personas' }]

  it('waits for the list, then restores the last template', () => {
    window.localStorage.setItem(QUERYTYPE_STORAGE_KEY, 'personas')
    const { result, rerender } = renderHook(({ available }) => useQueryType(available), { initialProps: { available: null } })
    expect(result.current[0]).toBe('free')
    expect(window.localStorage.getItem(QUERYTYPE_STORAGE_KEY)).toBe('personas')
    rerender({ available: list })
    expect(result.current[0]).toBe('personas')
  })

  it('falls back to the first template the bank offers', () => {
    const { result, rerender } = renderHook(({ available }) => useQueryType(available), { initialProps: { available: list } })
    act(() => result.current[1]('personas'))
    rerender({ available: [{ key: 'problems' }] })
    expect(result.current[0]).toBe('problems')
    expect(window.localStorage.getItem(QUERYTYPE_STORAGE_KEY)).toBe('problems')
  })
})

describe('useServerUrl', () => {
  it('starts from the build default and remembers only a different URL', () => {
    const { result } = renderHook(() => useServerUrl())
    const fallback = result.current[0]
    act(() => result.current[1]('https://annen.example.no'))
    expect(window.localStorage.getItem(SERVER_STORAGE_KEY)).toBe('https://annen.example.no')
    act(() => result.current[1](fallback))
    expect(window.localStorage.getItem(SERVER_STORAGE_KEY)).toBeNull()
  })

  it('ignores a stored value that is not a full URL', () => {
    window.localStorage.setItem(SERVER_STORAGE_KEY, 'https://lab')
    const { result } = renderHook(() => useServerUrl())
    expect(result.current[0]).not.toBe('https://lab')
  })
})
