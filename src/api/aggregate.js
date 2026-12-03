// Running an analysis: the aggregate job (start, poll, cancel) and skill
// questions. Calls take the server URL without its trailing slash.
import { apiFetch, jsonRequest } from './client.js'

// Waits between retries of a failed aggregate poll; one entry per retry.
export const POLL_RETRY_DELAYS = [800, 1600, 3200]
// A poll failure with a message meant for the user as is.
export class PollFailed extends Error {}

// Starts an aggregate analysis job; the answer carries its job_id.
export function startAggregate(base, body, signal) {
  return apiFetch(`${base}/aggregate/stream`, { ...jsonRequest('POST', body), signal })
}

// The job's events after the first `last`.
export function pollAggregate(base, jobId, last) {
  return apiFetch(`${base}/aggregate/stream/${jobId}?last=${last}`)
}

export function cancelAggregate(base, jobId) {
  return apiFetch(`${base}/aggregate/cancel/${jobId}`, { method: 'POST' })
}

// One skill question, alone or as the next turn of a samtale.
export function querySkill(base, body, signal) {
  return apiFetch(`${base}/skill/query`, { ...jsonRequest('POST', body), signal })
}
