import { describe, it, expect, vi, afterEach } from 'vitest'
import { formatBytes, formatEta, mdSlug, pageLocator, relTime, reportFilename, runEstimate } from '../../lib/format.js'

describe('relTime', () => {
  afterEach(() => vi.useRealTimers())
  const at = (secondsAgo) => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-03-10T12:00:00Z'))
    return relTime(Date.now() - secondsAgo * 1000)
  }
  it('reads seconds, minutes, hours and days', () => {
    expect(at(5)).toBe('nå nettopp')
    expect(at(120)).toBe('2 min siden')
    expect(at(3 * 3600)).toBe('3 t siden')
    expect(at(2 * 86400)).toBe('2 d siden')
  })
  it('falls back to a date after a week', () => {
    expect(at(10 * 86400)).toMatch(/\d/)
    expect(at(10 * 86400)).not.toMatch(/siden/)
  })
})

describe('formatEta', () => {
  it('rounds to minutes and hours', () => {
    expect(formatEta(10)).toBe('under ett minutt')
    expect(formatEta(300)).toBe('ca. 5 min')
    expect(formatEta(3600 + 600)).toBe('ca. 1 t 10 min')
  })
})

describe('formatBytes', () => {
  it('shows kB below a megabyte, MB above', () => {
    expect(formatBytes(0)).toBe('')
    expect(formatBytes(100)).toBe('1 kB')
    expect(formatBytes(2048)).toBe('2 kB')
    expect(formatBytes(3 * 1024 * 1024)).toBe('3.0 MB')
  })
})

describe('pageLocator', () => {
  it('names sections for .docx and pages otherwise', () => {
    expect(pageLocator('a.docx', 3)).toBe('Seksjon 3')
    expect(pageLocator('a.pdf', 3)).toBe('Side 3')
    expect(pageLocator('a.pdf', 3, { short: true })).toBe('s. 3')
  })
  it('returns null without a page', () => {
    expect(pageLocator('a.pdf', null)).toBeNull()
    expect(pageLocator('a.pdf', ' ')).toBeNull()
  })
})

describe('mdSlug', () => {
  it('keeps Norwegian letters and collapses the rest', () => {
    expect(mdSlug('Hva sier rapportene om ÆØÅ?')).toBe('hva-sier-rapportene-om-æøå')
    expect(mdSlug('')).toBe('svar')
    expect(mdSlug('???')).toBe('svar')
  })
})

describe('reportFilename', () => {
  it('builds the name the server would give', () => {
    expect(reportFilename('Hva nå?', 'docx')).toBe('Hva_nå_.docx')
    expect(reportFilename('', 'pdf')).toBe('rapport.pdf')
  })
})

describe('runEstimate', () => {
  it('says under a minute for small banks, longer for large ones', () => {
    expect(runEstimate(5)).toBe('vanligvis under ett minutt')
    expect(runEstimate(0)).toBe('vanligvis under ett minutt')
    expect(runEstimate(40)).toBe('vanligvis et par minutter')
    expect(runEstimate(200)).toBe('kan ta flere minutter')
  })
})
