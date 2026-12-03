import { isHttpUrl, safeHref } from '../../lib/url.js'
import { describe, it, expect } from 'vitest'

describe('safeHref', () => {
  it('keeps http(s) links', () => {
    expect(safeHref(' https://a.no/x ')).toBe('https://a.no/x')
    expect(safeHref('http://a.no')).toBe('http://a.no')
  })
  it('drops other schemes and junk', () => {
    expect(safeHref('javascript:alert(1)')).toBe('')
    expect(safeHref('data:text/html,hi')).toBe('')
    expect(safeHref('/relative')).toBe('')
    expect(safeHref(null)).toBe('')
  })
})

describe('isHttpUrl', () => {
  it('wants a full host name or localhost', () => {
    expect(isHttpUrl('https://lab.example.no')).toBe(true)
    expect(isHttpUrl('http://localhost:8000')).toBe(true)
    expect(isHttpUrl('https://lab')).toBe(false)
    expect(isHttpUrl('https://lab.')).toBe(false)
    expect(isHttpUrl('ftp://a.no')).toBe(false)
    expect(isHttpUrl('nonsense')).toBe(false)
  })
})
