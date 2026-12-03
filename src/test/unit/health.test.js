// Review D #5: a server that is still starting refuses connections, so the
// first half minute of failures must not send the user off to change a
// correct address.
import { describe, it, expect } from 'vitest'
import { UNREACHABLE_GRACE_MS, unreachableMessage } from '../../lib/health.js'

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
