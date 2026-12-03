import { describe, it, expect } from 'vitest'
import { HISTORY_MAX, historyKey, loadHistory, persistHistory } from '../../lib/history.js'

describe('history storage', () => {
  it('namespaces the key per user', () => {
    expect(historyKey(null)).toBe('digiung_lab.history')
    expect(historyKey('kari@x.no')).toBe('digiung_lab.history.kari@x.no')
  })
  it('round-trips and caps the list', () => {
    const list = Array.from({ length: HISTORY_MAX + 5 }, (_, i) => ({ id: i }))
    expect(persistHistory(list, 'u')).toHaveLength(HISTORY_MAX)
    expect(loadHistory('u')).toHaveLength(HISTORY_MAX)
    expect(loadHistory('someone-else')).toEqual([])
  })
  it('reads junk as an empty log', () => {
    window.localStorage.setItem(historyKey(null), '{not json')
    expect(loadHistory(null)).toEqual([])
    window.localStorage.setItem(historyKey(null), '{"a":1}')
    expect(loadHistory(null)).toEqual([])
  })
})
