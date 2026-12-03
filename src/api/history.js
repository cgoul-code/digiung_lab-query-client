// Who is signed in, and the conversation log kept for them on the server.
import { apiFetch, jsonRequest } from './client.js'

export function fetchMe(base) {
  return apiFetch(`${base}/me`, { cache: 'no-store' })
}

// Static Web Apps' own auth endpoint, on the page's origin.
export function fetchAuthMe() {
  return apiFetch('/.auth/me', { cache: 'no-store' })
}

export function fetchHistory(base) {
  return apiFetch(`${base}/history`, { cache: 'no-store' })
}

export function saveHistory(base, list) {
  return apiFetch(`${base}/history`, jsonRequest('PUT', { history: list }))
}
