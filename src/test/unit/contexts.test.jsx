import { BankLabelsContext, ServerContext, useBankName, useDocHref } from '../../app/contexts.js'
import { describe, it, expect } from 'vitest'
import { renderHook } from '@testing-library/react'

describe('useDocHref', () => {
  const wrapper = ({ children }) => <ServerContext.Provider value="http://api.test/">{children}</ServerContext.Provider>

  it('prefers the original source, then a server path', () => {
    const { result } = renderHook(() => useDocHref(), { wrapper })
    const href = result.current
    expect(href({ kilde_url: ' https://a.no/r ', doc_link: '/d/x' })).toBe('https://a.no/r')
    expect(href({ doc_link: '/d/x.pdf' })).toBe('http://api.test/d/x.pdf')
    expect(href({ kilde_url: 'javascript:alert(1)' })).toBe('')
    expect(href(null)).toBe('')
  })

  it('stays the same function between renders', () => {
    const { result, rerender } = renderHook(() => useDocHref(), { wrapper })
    const first = result.current
    rerender()
    expect(result.current).toBe(first)
  })

  it('builds nothing from a path without a server', () => {
    const { result } = renderHook(() => useDocHref())
    expect(result.current({ doc_link: '/d/x.pdf' })).toBe('')
  })
})

describe('useBankName', () => {
  it('shows the label, or the key when there is none', () => {
    const wrapper = ({ children }) => <BankLabelsContext.Provider value={{ ungdata: 'Ungdata-rapporter' }}>{children}</BankLabelsContext.Provider>
    const { result } = renderHook(() => useBankName(), { wrapper })
    expect(result.current('ungdata')).toBe('Ungdata-rapporter')
    expect(result.current('annen')).toBe('annen')
    expect(result.current('')).toBe('')
  })
})
