// Review D #5: a server that is still starting refuses connections, so the
// first half minute of failures must not send the user off to change a
// correct address.
import { describe, it, expect } from 'vitest'
import { POLL_LOADING_MS, POLL_STALLED_MS, UNREACHABLE_GRACE_MS, bankProgress, nextPollDelay, unreachableMessage } from '../../lib/health.js'

describe('unreachableMessage', () => {
  it('only says it keeps trying during the first 30 s', () => {
    const text = unreachableMessage('http://x.test', 0)
    expect(text).toBe('Får ikke kontakt med serveren på http://x.test – prøver igjen…')
    expect(unreachableMessage('http://x.test', UNREACHABLE_GRACE_MS - 1)).not.toMatch(/Sjekk adressen/)
  })

  it('points to Server-URL once the failures have lasted 30 s', () => {
    expect(unreachableMessage('http://x.test', UNREACHABLE_GRACE_MS)).toMatch(/Sjekk adressen under Innstillinger → Server-URL/)
  })
})

describe('bankProgress', () => {
  it('marks the first bank not yet done as the one loading now', () => {
    const p = bankProgress({ expected: ['a', 'b', 'c', 'd'], loaded: ['a'], failed: { b: 'boom' } })
    expect(p).toMatchObject({ total: 4, done: 1, failed: 1, current: 'c' })
    expect(p.banks.map(b => b.status)).toEqual(['loaded', 'failed', 'loading', 'pending'])
    expect(p.banks[1].error).toBe('boom')
  })

  it('has nothing to show while the server has not said what it loads', () => {
    expect(bankProgress({ expected: [], loaded: [], failed: {} })).toMatchObject({ total: 0, done: 0, current: null })
  })
})

describe('nextPollDelay', () => {
  it('polls fast while banks load, slowly once an error has nothing left to try', () => {
    expect(nextPollDelay({ state: 'loading', expected: [], loaded: [], failed: {} })).toBe(POLL_LOADING_MS)
    expect(nextPollDelay({ state: 'error', expected: ['a', 'b'], loaded: [], failed: { a: 'x' } })).toBe(POLL_LOADING_MS)
    expect(nextPollDelay({ state: 'error', expected: ['a', 'b'], loaded: ['b'], failed: { a: 'x' } })).toBe(POLL_STALLED_MS)
    expect(POLL_LOADING_MS).toBeLessThanOrEqual(2000)
    expect(POLL_LOADING_MS).toBeGreaterThanOrEqual(1000)
  })
})
