// Reading API answers.
//
// Azure answers a 502/504 or a too-large upload (413) with an HTML page, so
// parsing every answer as JSON used to show the user «Unexpected token '<'».
// All calls go through apiFetch() and readJson(): failures become an ApiError
// whose message is fit to show as is.
export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status   // 0 when the server could not be reached at all
    this.data = data       // the JSON body of an error answer, if there was one
  }
}

const NETWORK_ERROR_MESSAGE = 'Får ikke kontakt med serveren. Den kan være i ferd med å starte — prøv igjen om litt.'

export function httpErrorMessage(status) {
  if (status === 413) return 'Filen er for stor for serveren (feil 413).'
  if (status === 401 || status === 403) return `Ingen tilgang (feil ${status}).`
  if (status === 404) return 'Fant ikke det som ble etterspurt på serveren (feil 404).'
  if (status === 502 || status === 503 || status === 504) {
    return `Serveren svarer ikke akkurat nå (feil ${status}). Den kan være i ferd med å starte — prøv igjen om litt.`
  }
  return `Serveren svarte med en feil (${status}).`
}

// fetch() that turns «could not connect» into an ApiError with status 0.
// Aborts are passed through untouched.
export async function apiFetch(url, options) {
  try {
    return await fetch(url, options)
  } catch (e) {
    if (e?.name === 'AbortError') throw e
    throw new ApiError(NETWORK_ERROR_MESSAGE, 0)
  }
}

// Answers the client knows by their `code`, worded for the user. The server's
// `error` for these is either English or names the conflict in its own terms.
const CODE_MESSAGES = {
  duplicate: (d) => `Filen er allerede i bruk av en annen oppføring${d.conflict_key ? ` («${d.conflict_key}»)` : ''}.`,
}

// The server's own words when it sent any: `message` (the 503 while loading
// carries a code in `error` and the text in `message`), then `error`, which
// the server words as a short Norwegian text.
function errorMessage(status, body) {
  if (body) {
    const byCode = CODE_MESSAGES[body.code]
    if (byCode) return byCode(body)
    if (typeof body.message === 'string' && body.message.trim()) return body.message
    // A bare code such as 'server_not_ready' is no message.
    if (typeof body.error === 'string' && body.error.trim() && !/^[a-z_]+$/.test(body.error)) return body.error
  }
  return httpErrorMessage(status)
}

// The JSON body of a successful answer. Throws an ApiError otherwise, using
// the server's own message (`message`, then `error`) when it sent one.
export async function readJson(res) {
  const type = res.headers.get('content-type') || ''
  let data
  let parsed = false
  if (/json/i.test(type)) {
    try { data = await res.json(); parsed = true } catch { /* fall through */ }
  }
  if (!res.ok) {
    const body = parsed && data && typeof data === 'object' ? data : null
    throw new ApiError(errorMessage(res.status, body), res.status, body)
  }
  if (!parsed) {
    throw new ApiError('Serveren svarte med noe annet enn ventet. Kontroller Server-URL, eller prøv igjen om litt.', res.status)
  }
  return data
}

// A server that is still loading its indexes refuses connections outright, so
// the fetch throws rather than returning a status. Both that and a 502/503/504
// mean «not up yet» — worth waiting for, unlike a 404 or a 400.
export async function fetchWithRetry(url, options, { attempts = 5, onWait } = {}) {
  let delay = 800
  for (let i = 1; i <= attempts; i++) {
    let res = null
    try {
      res = await apiFetch(url, options)
      if (res.status !== 502 && res.status !== 503 && res.status !== 504) return res
    } catch (e) {
      if (i === attempts) throw e
    }
    if (i === attempts) return res
    onWait?.(i, attempts)
    await new Promise(r => setTimeout(r, delay))
    delay = Math.min(delay * 2, 6000)
  }
  return null
}

// Options for a request that sends a JSON body.
export function jsonRequest(method, body) {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
}
