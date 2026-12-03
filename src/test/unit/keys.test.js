import { describe, it, expect } from 'vitest'
import { bankKeyFromLabel, entryKey, entrySource, slugKey, uniqueKey } from '../../lib/keys.js'

describe('bankKeyFromLabel', () => {
  it('keeps a valid key as typed', () => {
    expect(bankKeyFromLabel('Ungdata_2024')).toBe('Ungdata_2024')
  })
  it('spells out æ/ø/å and collapses the rest', () => {
    expect(bankKeyFromLabel('Bærum skole – rapporter')).toBe('baerum_skole_rapporter')
    expect(bankKeyFromLabel('Grønn årsrapport')).toBe('gronn_aarsrapport')
  })
})

describe('slugKey and uniqueKey', () => {
  it('folds a heading into a JSON key', () => {
    expect(slugKey('Tiltak på skolen')).toBe('tiltak_pa_skolen')
    expect(slugKey(null)).toBe('')
  })
  it('avoids reserved and taken keys', () => {
    expect(uniqueKey('Label', new Set())).toBe('label_2')
    expect(uniqueKey('Funn', new Set(['funn', 'funn_2']))).toBe('funn_3')
    expect(uniqueKey('?', new Set())).toBe('felt')
  })
})

describe('entryKey and entrySource', () => {
  it('prefers the URL, then the file name', () => {
    expect(entryKey({ url: 'https://a.no', filnavn: 'x.pdf' })).toBe('https://a.no')
    expect(entryKey({ filnavn: 'x.pdf' })).toBe('x.pdf')
    expect(entryKey({})).toBe('')
    expect(entrySource({ filnavn: 'dir\\sub/x.pdf' })).toBe('x.pdf')
    expect(entrySource({})).toBe('—')
  })
})
