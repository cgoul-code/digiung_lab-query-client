// Administering analysemaler (query types) and which ones each bank offers.
// Calls take the server URL without its trailing slash and return the Response.
import { apiFetch, jsonRequest } from './client.js'

export function fetchAdminQueryTypes(base) {
  return apiFetch(`${base}/admin/query-types`)
}

// The prompts the server would write from a veiviser's answers.
export function composeTemplate(base, wizard) {
  return apiFetch(`${base}/admin/query-types/compose`, jsonRequest('POST', { wizard }))
}

// Creates a template, or updates `key` when given.
export function saveQueryType(base, key, body) {
  const url = key
    ? `${base}/admin/query-types/${encodeURIComponent(key)}`
    : `${base}/admin/query-types`
  return apiFetch(url, jsonRequest(key ? 'PUT' : 'POST', body))
}

export function suggestQueryType(base, label, description) {
  return apiFetch(`${base}/admin/query-types/suggest`, jsonRequest('POST', { label, description }))
}

export function setQueryTypeBuiltin(base, key, builtin) {
  return apiFetch(`${base}/admin/query-types/${encodeURIComponent(key)}/builtin`, jsonRequest('POST', { builtin }))
}

export function deleteQueryType(base, key) {
  return apiFetch(`${base}/admin/query-types/${encodeURIComponent(key)}`, { method: 'DELETE' })
}

export function saveBankQueryTypes(base, indexName, keys) {
  return apiFetch(`${base}/admin/index-query-types/${encodeURIComponent(indexName)}`,
    jsonRequest('PUT', { query_types: keys }))
}
