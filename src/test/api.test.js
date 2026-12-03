// Unit tests for the fetch helpers in src/api/client.js (audit M1, server phase B
// error contract).
import { describe, it, expect, vi } from 'vitest'
import { ApiError, apiFetch, readJson } from '../api/client.js'

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json' },
})

describe('readJson', () => {
  it('returns the body of a JSON answer', async () => {
    expect(await readJson(json({ a: 1 }))).toEqual({ a: 1 })
  })

  it('turns an HTML 502 into a Norwegian message', async () => {
    const res = new Response('<html>Bad Gateway</html>', { status: 502, headers: { 'Content-Type': 'text/html' } })
    const err = await readJson(res).catch(e => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.status).toBe(502)
    expect(err.message).toMatch(/^Serveren svarer ikke akkurat nå \(feil 502\)/)
  })

  it('names a 413 as a file that is too large', async () => {
    const res = new Response('<html>Too large</html>', { status: 413, headers: { 'Content-Type': 'text/html' } })
    expect((await readJson(res).catch(e => e)).message).toMatch(/for stor/)
  })

  it('rejects a 200 that is not JSON (wrong Server-URL, login page)', async () => {
    const res = new Response('<html></html>', { status: 200, headers: { 'Content-Type': 'text/html' } })
    expect((await readJson(res).catch(e => e)).message).toMatch(/noe annet enn ventet/)
  })

  it('shows the server\'s own error text and keeps the body', async () => {
    const err = await readJson(json({ error: 'For mange analyser kjører akkurat nå. Prøv igjen om litt.', code: 'too_many_jobs' }, 429)).catch(e => e)
    expect(err.message).toBe('For mange analyser kjører akkurat nå. Prøv igjen om litt.')
    expect(err.data.code).toBe('too_many_jobs')
  })

  it('prefers message over a bare error code (503 while loading)', async () => {
    const err = await readJson(json({ error: 'server_not_ready', message: 'Laster dokumentbanker…' }, 503)).catch(e => e)
    expect(err.message).toBe('Laster dokumentbanker…')
    const bare = await readJson(json({ error: 'server_not_ready' }, 503)).catch(e => e)
    expect(bare.message).toMatch(/feil 503/)
  })

  it('words a duplicate upload (409 code "duplicate") in Norwegian', async () => {
    const err = await readJson(json({ error: "Entry with key 'a.pdf' already exists", code: 'duplicate', conflict_key: 'a.pdf' }, 409)).catch(e => e)
    expect(err.message).toBe('Filen er allerede i bruk av en annen oppføring («a.pdf»).')
  })
})

describe('apiFetch', () => {
  it('turns a network failure into an ApiError with status 0', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const err = await apiFetch('http://api.test/x').catch(e => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.status).toBe(0)
    expect(err.message).toMatch(/^Får ikke kontakt med serveren/)
  })

  it('passes aborts through', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new DOMException('aborted', 'AbortError'))
    expect((await apiFetch('http://api.test/x').catch(e => e)).name).toBe('AbortError')
  })
})
