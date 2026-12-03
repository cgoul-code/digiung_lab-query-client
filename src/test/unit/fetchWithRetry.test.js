import { ApiError, fetchWithRetry } from '../../api/client.js'
import { describe, it, expect, vi } from 'vitest'

const status = (s) => new Response('', { status: s })

describe('fetchWithRetry', () => {
  it('waits out a 503 and a refused connection, then returns the answer', async () => {
    vi.useFakeTimers()
    const fetch = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(status(503))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(status(200))
    const onWait = vi.fn()
    const p = fetchWithRetry('http://x.test/a', undefined, { onWait })
    await vi.runAllTimersAsync()
    expect((await p).status).toBe(200)
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(onWait.mock.calls).toEqual([[1, 5], [2, 5]])
    vi.useRealTimers()
  })

  it('returns a 404 at once', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(status(404))
    expect((await fetchWithRetry('http://x.test/a')).status).toBe(404)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('gives up after the last attempt', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(status(502))
    expect((await fetchWithRetry('http://x.test/a', undefined, { attempts: 1 })).status).toBe(502)
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(fetchWithRetry('http://x.test/a', undefined, { attempts: 1 })).rejects.toBeInstanceOf(ApiError)
  })
})
