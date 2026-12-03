// What the analysis screen loads from the server: the banks, their labels and
// templates, example questions, filter values, skills and the server's health.
// Each call takes the server URL without its trailing slash and returns the
// Response, for the caller to read with readJson().
import { apiFetch } from './client.js'

export function fetchHealth(base, signal) {
  return apiFetch(`${base}/health`, { cache: 'no-store', signal })
}

// What only this server's /health answers with: a JSON object with a boolean
// `ready`. Anything else (an HTML page, another API) is some other server.
export function isHealthBody(data) {
  return !!data && typeof data === 'object' && typeof data.ready === 'boolean'
}

export function fetchIndexes(base, signal) {
  return apiFetch(`${base}/indexes`, signal ? { signal } : undefined)
}

export function fetchBankLabels(base, signal) {
  return apiFetch(`${base}/bank-labels`, signal ? { signal } : undefined)
}

export function fetchQueryTypes(base, signal) {
  return apiFetch(`${base}/query-types`, signal ? { signal } : undefined)
}

// Which templates each bank offers ({ indexName: [keys] }).
export function fetchIndexQueryTypes(base, signal) {
  return apiFetch(`${base}/admin/index-query-types`, signal ? { signal } : undefined)
}

export function fetchExampleQuestions(base, signal) {
  return apiFetch(`${base}/admin/example-questions`, signal ? { signal } : undefined)
}

export function fetchFilterOptions(base, indexName, signal) {
  const qs   = indexName ? `?index_name=${encodeURIComponent(indexName)}` : ''
  return apiFetch(`${base}/document-store/filter-options${qs}`, signal ? { signal } : undefined)
}

export function fetchBankSkills(base, indexName) {
  return apiFetch(`${base}/skills?index_name=${encodeURIComponent(indexName)}`)
}
