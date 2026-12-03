import { useEntryList } from '../../features/admin-docs/useEntryList.js'
import { BLANK_VALUE } from '../../lib/listFilter.js'
import { describe, it, expect } from 'vitest'
import { act, renderHook } from '@testing-library/react'

const entries = [
  { url: 'https://a.no', tittel: 'Ungdata Oslo', segment: 'Skole', publisert_arstall: 2023 },
  { filnavn: 'b.pdf', tittel: 'Bergen', segment: '', publisert_arstall: 2024 },
]

describe('useEntryList', () => {
  it('offers each column\'s values and filters on them', () => {
    const { result } = renderHook(() => useEntryList('', '', entries))
    expect(result.current.filterValues.publisert_arstall).toEqual({ values: ['2024', '2023'], blanks: false })
    expect(result.current.filterValues.segment).toEqual({ values: ['Skole'], blanks: true })
    expect(result.current.filterActive).toBe(false)
    expect(result.current.shownEntries).toHaveLength(2)
    act(() => result.current.setListFilter(f => ({ ...f, segment: BLANK_VALUE })))
    expect(result.current.filterActive).toBe(true)
    expect(result.current.shownEntries.map(e => e.tittel)).toEqual(['Bergen'])
    expect(result.current.shownPages).toEqual({ sum: 0, unknown: 1 })
  })

  it('clears the filter when the bank changes', () => {
    const { result, rerender } = renderHook(({ bank }) => useEntryList('', bank, entries), { initialProps: { bank: '' } })
    act(() => result.current.setListFilter(f => ({ ...f, tittel: 'oslo' })))
    expect(result.current.shownEntries).toHaveLength(1)
    rerender({ bank: undefined })
    expect(result.current.filterActive).toBe(false)
    expect(result.current.shownEntries).toHaveLength(2)
  })
})
