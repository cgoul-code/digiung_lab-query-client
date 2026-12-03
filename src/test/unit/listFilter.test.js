import { BLANK_VALUE, listFilterMatch } from '../../lib/listFilter.js'
import { describe, it, expect } from 'vitest'

describe('listFilterMatch', () => {
  const text = { key: 'tittel', kind: 'text' }
  const source = { key: 'kilde', kind: 'source' }
  const pick = { key: 'segment', kind: 'select' }
  it('matches everything when the filter is empty', () => {
    expect(listFilterMatch({}, text, '')).toBe(true)
  })
  it('matches text case-insensitively', () => {
    expect(listFilterMatch({ tittel: 'Ungdata Oslo' }, text, 'oslo')).toBe(true)
    expect(listFilterMatch({ tittel: 'Ungdata' }, text, 'bergen')).toBe(false)
  })
  it('tells URL rows from file rows', () => {
    expect(listFilterMatch({ url: 'https://a.no' }, source, 'url')).toBe(true)
    expect(listFilterMatch({ filnavn: 'a.pdf' }, source, 'fil')).toBe(true)
    expect(listFilterMatch({ filnavn: 'a.pdf' }, source, 'url')).toBe(false)
  })
  it('matches exact values and the blank value', () => {
    expect(listFilterMatch({ segment: ' Skole ' }, pick, 'Skole')).toBe(true)
    expect(listFilterMatch({ segment: '' }, pick, BLANK_VALUE)).toBe(true)
    expect(listFilterMatch({ segment: 'Skole' }, pick, BLANK_VALUE)).toBe(false)
    expect(listFilterMatch({}, pick, 'Skole')).toBe(false)
  })
})
