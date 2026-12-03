import { csvCell, entriesToCsv } from '../../lib/csv.js'
import { describe, it, expect } from 'vitest'

describe('csvCell', () => {
  it('quotes commas, quotes and line breaks', () => {
    expect(csvCell('a,b')).toBe('"a,b"')
    expect(csvCell('si "hei"')).toBe('"si ""hei"""')
    expect(csvCell('a\nb')).toBe('"a\nb"')
    expect(csvCell(null)).toBe('')
  })
  it('defuses spreadsheet formulas', () => {
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)")
    expect(csvCell('-1')).toBe("'-1")
  })
})

describe('entriesToCsv', () => {
  it('writes a BOM, a header and CRLF rows', () => {
    const csv = entriesToCsv([{ tittel: 'Rapport', url: 'https://a.no/r', publisert_arstall: 2024 }])
    expect(csv.startsWith('﻿Tittel,Kilde,Kildetype,')).toBe(true)
    const rows = csv.slice(1).split('\r\n')
    expect(rows).toHaveLength(3)
    expect(rows[2]).toBe('')
    expect(rows[1]).toBe('Rapport,https://a.no/r,Nettside,,,,2024,,,,https://a.no/r,')
  })
})
