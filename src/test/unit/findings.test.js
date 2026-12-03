import { chunksForPages, normTitle } from '../../lib/findings.js'
import { describe, it, expect } from 'vitest'

describe('normTitle', () => {
  it('compares words only', () => {
    expect(normTitle('«Ungdata» – 2024: Rapport')).toBe('ungdata 2024 rapport')
    expect(normTitle(undefined)).toBe('')
  })
})

describe('chunksForPages', () => {
  const entry = { chunks: [{ page: 1 }, { page: '2' }, { page: 3 }] }
  it('narrows to the named pages', () => {
    expect(chunksForPages(entry, [2, ' 3'])).toEqual([{ page: '2' }, { page: 3 }])
  })
  it('falls back to every chunk', () => {
    expect(chunksForPages(entry, [])).toBe(entry.chunks)
    expect(chunksForPages(entry, [9])).toBe(entry.chunks)
    expect(chunksForPages(null, [1])).toEqual([])
  })
})
