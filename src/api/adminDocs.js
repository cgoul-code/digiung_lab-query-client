// Administering a dokumentbank: its documents, building the index, the bank
// itself, its label and example questions. Calls take the server URL without
// its trailing slash and return the Response.
import { apiFetch, fetchWithRetry, jsonRequest } from './client.js'

// The document list of a bank, or one document in it.
export function entriesUrl(base, indexName, key) {
  return `${base}/admin/entries?index_name=${encodeURIComponent(indexName)}`
    + (key ? `&key=${encodeURIComponent(key)}` : '')
}

export function fetchEntries(base, indexName) {
  return apiFetch(entriesUrl(base, indexName))
}

// Waits out a server that is still starting (see fetchWithRetry).
export function fetchEntriesWithRetry(base, indexName, retry) {
  return fetchWithRetry(entriesUrl(base, indexName), undefined, retry)
}

export function addEntry(base, indexName, entry) {
  return apiFetch(entriesUrl(base, indexName), jsonRequest('POST', entry))
}

// A file, with its metadata as form fields (and `replace_key` to replace a
// URL entry with the file).
export function uploadEntry(base, indexName, formData) {
  return apiFetch(entriesUrl(base, indexName), { method: 'POST', body: formData })
}

export function updateEntry(base, indexName, key, entry) {
  return apiFetch(entriesUrl(base, indexName, key), jsonRequest('PUT', entry))
}

export function deleteEntry(base, indexName, key) {
  return apiFetch(entriesUrl(base, indexName, key), { method: 'DELETE' })
}

export function fetchEntryStats(base, indexName) {
  return apiFetch(`${base}/admin/entries/stats?index_name=${encodeURIComponent(indexName)}`)
}

// Metadata suggested for a document already in the bank.
export function deriveEntryMetadata(base, indexName, key) {
  return apiFetch(`${base}/admin/derive-metadata`, jsonRequest('POST', { index_name: indexName, key }))
}

// Metadata suggested for a file about to be added.
export function deriveFileMetadata(base, formData) {
  return apiFetch(`${base}/admin/derive-metadata`, { method: 'POST', body: formData })
}

export function startReindex(base, indexName, mode) {
  return apiFetch(`${base}/admin/reindex?index_name=${encodeURIComponent(indexName)}&mode=${mode}`, { method: 'POST' })
}

// A build job's events after the first `last`. The job id goes in as given.
export function pollReindex(base, jobId, last) {
  return apiFetch(`${base}/admin/reindex/${jobId}?last=${last}`)
}

export function backfillManifest(base, indexName) {
  return apiFetch(
    `${base}/admin/reindex/backfill-manifest?index_name=${encodeURIComponent(indexName)}`,
    { method: 'POST' })
}

export function fetchPendingWithRetry(base, indexName) {
  return fetchWithRetry(`${base}/admin/reindex/pending?index_name=${encodeURIComponent(indexName)}`)
}

export function fetchReports(base) {
  return apiFetch(`${base}/admin/reports`)
}

export function saveExampleQuestions(base, indexName, questions) {
  return apiFetch(`${base}/admin/example-questions/${encodeURIComponent(indexName)}`,
    jsonRequest('PUT', { questions }))
}

// { name, entries, query_types }
export function createIndex(base, body) {
  return apiFetch(`${base}/admin/indexes`, jsonRequest('POST', body))
}

// The endpoint wants the name twice — a mistargeted call fails instead of
// wiping the wrong bank.
export function deleteIndex(base, indexName) {
  const q = encodeURIComponent(indexName)
  return apiFetch(`${base}/admin/indexes?index_name=${q}&confirm=${q}`, { method: 'DELETE' })
}

export function saveBankLabel(base, indexName, label) {
  return apiFetch(`${base}/admin/bank-labels/${encodeURIComponent(indexName)}`, jsonRequest('PUT', { label }))
}
